// web/app/pdf_reader.js
window.StudioPdfReader = (() => {
  const DOMAINS = [
    'Philosophy',
    'Neuroscience/Psychology',
    'Linguistics',
    'Sociology/History/Anthropology',
    'Political Science & Economics',
    'Mathematics & Physics',
    'Computation & Data Science'
  ];

  const TRANSLATE_LANGS = [
    ['auto', 'Detect Language'],
    ['en', 'English'],
    ['es', 'Español'],
    ['fr', 'Français'],
    ['de', 'Deutsch'],
    ['it', 'Italiano'],
    ['pt', 'Português'],
    ['ja', '日本語'],
    ['ko', '한국어'],
    ['zh-CN', '中文 (简体)'],
    ['ar', 'العربية'],
    ['ru', 'Русский']
  ];

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function ensurePaperJournalFields(paper) {
    if (!Array.isArray(paper.highlights)) paper.highlights = [];
    if (!paper.journalNotes || typeof paper.journalNotes !== 'object') {
      paper.journalNotes = {
        thesis: '',
        takeaway: '',
        questions: '',
        synthesis: ''
      };
    }
    if (!Array.isArray(paper.ocrPages) || !paper.ocrPages.length) {
      const seed =
        paper.snippet ||
        (paper.highlights.length
          ? paper.highlights.map((h) => h.quote).join('\n\n')
          : 'No OCR/scanned text attached yet. Paste scanned text below or switch to Split/Scan mode to inspect the PDF.');
      paper.ocrPages = [seed];
    }
    if (!paper.translationState || typeof paper.translationState !== 'object') {
      paper.translationState = {
        sourceLang: 'auto',
        targetLang: 'en',
        translated: false,
        cache: {}
      };
    }
    if (window.StudioScholar?.ensurePaperDomains) {
      window.StudioScholar.ensurePaperDomains(paper);
    } else if (!Array.isArray(paper.domains) || !paper.domains.length) {
      paper.domains = ['Linguistics'];
    }
  }

  async function translateScannedText(text, sourceLang, targetLang) {
    const clean = String(text || '').trim();
    if (!clean) return '';

    // 1. Optional Electron/desktop bridge if exposed by host
    if (window.typologyDesktop?.translateText) {
      try {
        const res = await window.typologyDesktop.translateText({ text: clean, sourceLang, targetLang });
        if (res?.ok && res.translatedText) return res.translatedText;
      } catch {}
    }

    // 2. Remote Google Translate public endpoint (chunked for scanned pages)
    const chunks = clean.match(/[\s\S]{1,1400}(?:\s|$)/g) || [clean];
    try {
      const out = [];
      for (const chunk of chunks) {
        const url = new URL('https://translate.googleapis.com/translate_a/single');
        url.searchParams.set('client', 'gtx');
        url.searchParams.set('sl', sourceLang || 'auto');
        url.searchParams.set('tl', targetLang || 'en');
        url.searchParams.set('dt', 't');
        url.searchParams.set('q', chunk);
        const resp = await fetch(url.toString());
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        const segs = Array.isArray(data?.[0]) ? data[0].map((s) => s?.[0] || '').join('') : '';
        if (!segs) throw new Error('Empty translation payload');
        out.push(segs);
      }
      return out.join(' ').trim();
    } catch {
      // 3. Offline fallback via SharedLanguageStudioCore if available
      if (window.SharedLanguageStudioCore?.translateBidirectional) {
        const store = window.StudioStore?.get?.();
        const langTarget = store?.conlangs?.[0] || store?.languagePages?.[0] || null;
        if (langTarget) {
          const dir = targetLang === 'en' ? 'l2-to-en' : 'en-to-l2';
          const tr = window.SharedLanguageStudioCore.translateBidirectional(langTarget, null, clean, dir);
          if (tr?.output) return `${tr.output}  [offline studio fallback]`;
        }
      }
      return `[Offline/CORS fallback — ${sourceLang} → ${targetLang}]\n${clean}`;
    }
  }

  function openPaperModal(paperId) {
    const store = StudioStore.get();
    const paper = (store.papers || []).find((p) => p.id === paperId);
    if (!paper) return;
    ensurePaperJournalFields(paper);

    const origin =
      window.location.origin && window.location.origin.startsWith('http')
        ? window.location.origin
        : 'http://127.0.0.1:48921';

    const pdfUrl = paper.pdfPath
      ? `${origin}/user-files/scholar_papers/${encodeURIComponent(paper.pdfPath.split(/[\\/]/).pop())}`
      : paper.pdfUrl || '';

    let viewMode = 'folio'; // 'folio' | 'split' | 'scan'
    let currentPageIdx = 0;
    let fontScale = 1;
    let statusMsg = 'Ready';
    let busyTranslate = false;

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box" style="width:min(1360px,96vw);height:min(90vh,920px);display:flex;flex-direction:column;">
        <div id="topbar" style="gap:10px;flex-wrap:wrap;">
          <div class="row" style="gap:8px;min-width:0;flex:1;">
            <span class="pill" style="background:#0f172a;color:#38bdf8;border-color:#0284c7;">FOLIO READER</span>
            <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(paper.title)}</strong>
          </div>

          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <div class="row" style="gap:2px;background:var(--table-bg);padding:2px;border-radius:6px;border:1px solid var(--card-border);">
              <button type="button" class="btn pdf-mode-btn" data-mode="folio" style="padding:4px 9px;font-size:11.5px;">📖 Folio</button>
              <button type="button" class="btn ghost pdf-mode-btn" data-mode="split" style="padding:4px 9px;font-size:11.5px;">◫ Split Scan</button>
              <button type="button" class="btn ghost pdf-mode-btn" data-mode="scan" style="padding:4px 9px;font-size:11.5px;">📄 Scan PDF</button>
            </div>

            <div class="row" style="gap:4px;background:var(--table-bg);padding:3px 7px;border-radius:6px;border:1px solid var(--card-border);">
              <span style="font-size:11.5px;">🌐</span>
              <select id="pdf-tr-src" style="font-size:11.5px;padding:2px 4px;">
                ${TRANSLATE_LANGS.map(([c, l]) => `<option value="${c}" ${paper.translationState.sourceLang === c ? 'selected' : ''}>${l}</option>`).join('')}
              </select>
              <span style="font-size:11px;color:var(--muted);">→</span>
              <select id="pdf-tr-dst" style="font-size:11.5px;padding:2px 4px;">
                ${TRANSLATE_LANGS.filter(([c]) => c !== 'auto').map(([c, l]) => `<option value="${c}" ${paper.translationState.targetLang === c ? 'selected' : ''}>${l}</option>`).join('')}
              </select>
              <button type="button" class="btn secondary" id="pdf-tr-toggle" style="padding:3px 9px;font-size:11.5px;">
                ${paper.translationState.translated ? 'Original' : 'Translate Page'}
              </button>
            </div>

            <button type="button" class="btn" id="pdf-toggle-highlight-form" style="padding:5px 10px;font-size:11.5px;">+ Quote</button>
            <button type="button" class="btn danger" id="pdf-close" style="padding:5px 10px;font-size:11.5px;">Close</button>
          </div>
        </div>

        <div style="flex:1;display:grid;grid-template-columns:1.55fr 1fr;overflow:hidden;">
          <!-- Left: Non-typical Journal Folio / Scan Canvas -->
          <div style="display:flex;flex-direction:column;background:#0f172a;color:#e2e8f0;overflow:hidden;">
            <div class="row" style="justify-content:space-between;padding:7px 12px;background:#1e293b;border-bottom:1px solid #334155;font-size:12px;">
              <div class="row" style="gap:6px;">
                <button type="button" class="btn ghost" id="pdf-prev-page" style="padding:2px 8px;font-size:11px;color:#e2e8f0;">‹ Prev</button>
                <span id="pdf-page-indicator" class="mono">Page 1 / 1</span>
                <button type="button" class="btn ghost" id="pdf-next-page" style="padding:2px 8px;font-size:11px;color:#e2e8f0;">Next ›</button>
                <button type="button" class="btn ghost" id="pdf-add-page" style="padding:2px 8px;font-size:11px;color:#e2e8f0;">+ OCR Page</button>
              </div>
              <div class="row" style="gap:6px;">
                <span id="pdf-tr-status" style="font-size:11px;color:#93c5fd;">${escHtml(statusMsg)}</span>
                <button type="button" class="btn ghost" id="pdf-font-dec" style="padding:2px 7px;font-size:11px;color:#e2e8f0;">A-</button>
                <button type="button" class="btn ghost" id="pdf-font-inc" style="padding:2px 7px;font-size:11px;color:#e2e8f0;">A+</button>
              </div>
            </div>

            <div id="pdf-reader-canvas" style="flex:1;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:14px;"></div>
          </div>

          <!-- Right: Journal Notes, Metadata & Quote Highlights -->
          <div style="overflow:auto;padding:16px;border-left:1px solid var(--card-border);background:var(--modal-bg);color:var(--text);">
            <div class="card" style="padding:12px;margin-bottom:12px;border-left:4px solid #0284c7;">
              <div class="row" style="justify-content:space-between;margin-bottom:8px;">
                <h3 style="margin:0;color:var(--heading-color);">📓 Journal Notes</h3>
                <button type="button" class="btn ghost" id="pdf-copy-md" style="padding:3px 8px;font-size:11px;">Copy Markdown</button>
              </div>
              <label style="display:block;font-size:11.5px;margin-bottom:6px;">Core Claim / Thesis
                <input id="jn-thesis" value="${escHtml(paper.journalNotes.thesis)}" placeholder="What is the central argument?" style="width:100%;margin-top:2px;" />
              </label>
              <label style="display:block;font-size:11.5px;margin-bottom:6px;">Key Evidence / Takeaway
                <textarea id="jn-takeaway" rows="2" style="width:100%;margin-top:2px;" placeholder="Findings, datasets, or counterarguments...">${escHtml(paper.journalNotes.takeaway)}</textarea>
              </label>
              <div class="grid-2" style="gap:8px;">
                <label style="display:block;font-size:11.5px;">Open Questions
                  <textarea id="jn-questions" rows="2" style="width:100%;margin-top:2px;" placeholder="Follow-ups or critiques...">${escHtml(paper.journalNotes.questions)}</textarea>
                </label>
                <label style="display:block;font-size:11.5px;">Synthesis
                  <textarea id="jn-synthesis" rows="2" style="width:100%;margin-top:2px;" placeholder="How this connects to other papers...">${escHtml(paper.journalNotes.synthesis)}</textarea>
                </label>
              </div>
            </div>

            <div class="row" style="justify-content:space-between;margin-bottom:8px;">
              <h3 style="margin:0;color:var(--heading-color);">Domains (Up to 2 Tags)</h3>
              <button type="button" class="btn ghost" id="pm-auto-dom" style="padding:3px 8px;font-size:11px;">Re-Auto-Detect</button>
            </div>
            <div class="grid-2" style="margin-bottom:10px;padding:8px;border:1px solid var(--card-border);border-radius:6px;background:var(--table-bg);">
              ${DOMAINS.map(
                (d) => `
                <label style="font-size:11.5px;display:flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="checkbox" class="pm-dom-chk" value="${d}" ${paper.domains.includes(d) ? 'checked' : ''} />
                  <span>${d}</span>
                </label>`
              ).join('')}
            </div>

            <div class="grid-2" style="margin-bottom:12px;">
              <label style="font-size:11.5px;">Theory / Approach
                <input id="pm-theory" value="${escHtml(paper.theory)}" style="width:100%;margin-top:2px;" />
              </label>
              <label style="font-size:11.5px;">Methodology
                <input id="pm-meth" value="${escHtml(paper.methodology)}" style="width:100%;margin-top:2px;" />
              </label>
              <label style="grid-column:1 / -1;font-size:11.5px;">Keywords (comma-separated)
                <input id="pm-feat" value="${escHtml((paper.features || []).join(', '))}" style="width:100%;margin-top:2px;" />
              </label>
            </div>

            <div id="pdf-new-hl-drawer" class="card" style="display:none;border-left:4px solid #eab308;padding:12px;margin-bottom:12px;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <strong>New Quote Highlight</strong>
                <button type="button" class="btn ghost" id="pdf-paste-clip" style="padding:3px 8px;font-size:11.5px;">Paste Clipboard</button>
              </div>
              <label style="display:block;font-size:12px;margin-bottom:6px;">Quoted Passage
                <textarea id="pdf-new-quote" rows="3" style="width:100%;margin-top:3px;" placeholder="Paste passage or selected text..."></textarea>
              </label>
              <div class="grid-2" style="margin-bottom:8px;">
                <label style="font-size:12px;">Page
                  <input id="pdf-new-page" type="number" min="1" value="${currentPageIdx + 1}" style="width:100%;margin-top:3px;" />
                </label>
                <label style="font-size:12px;">Tag
                  <input id="pdf-new-tag" placeholder="e.g. Alignment, Ontology..." style="width:100%;margin-top:3px;" />
                </label>
              </div>
              <label style="display:block;font-size:12px;margin-bottom:8px;">Note
                <textarea id="pdf-new-note" rows="2" style="width:100%;margin-top:3px;" placeholder="Analytical note..."></textarea>
              </label>
              <div class="row" style="justify-content:flex-end;">
                <button type="button" class="btn ghost" id="pdf-cancel-hl">Cancel</button>
                <button type="button" class="btn" id="pdf-save-hl">Save Highlight</button>
              </div>
            </div>

            <hr style="border-color:var(--card-border);" />
            <div class="row" style="justify-content:space-between;margin-bottom:8px;">
              <h3 style="margin:0;color:var(--heading-color);">Quote Highlights (<span id="pdf-hl-count">${paper.highlights.length}</span>)</h3>
              <button type="button" class="btn" id="pdf-inline-open-hl" style="padding:4px 9px;font-size:11.5px;">+ New Quote</button>
            </div>
            <div id="pdf-highlights-list"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const canvas = modal.querySelector('#pdf-reader-canvas');
    const trStatus = modal.querySelector('#pdf-tr-status');
    const trToggleBtn = modal.querySelector('#pdf-tr-toggle');
    const srcSel = modal.querySelector('#pdf-tr-src');
    const dstSel = modal.querySelector('#pdf-tr-dst');

    function getCacheKey(pageIdx) {
      return `${pageIdx}:${paper.translationState.sourceLang}->${paper.translationState.targetLang}`;
    }

    function renderCanvas() {
      const totalPages = paper.ocrPages.length;
      currentPageIdx = Math.max(0, Math.min(currentPageIdx, totalPages - 1));
      modal.querySelector('#pdf-page-indicator').textContent = `Page ${currentPageIdx + 1} / ${totalPages}`;
      trToggleBtn.textContent = paper.translationState.translated ? 'Show Original' : 'Translate Page';
      trStatus.textContent = statusMsg;

      modal.querySelectorAll('.pdf-mode-btn').forEach((b) => {
        const active = b.dataset.mode === viewMode;
        b.classList.toggle('ghost', !active);
      });

      const rawPageText = paper.ocrPages[currentPageIdx] || '';
      const cacheKey = getCacheKey(currentPageIdx);
      const cachedTranslation = paper.translationState.cache[cacheKey] || '';
      const activeText =
        paper.translationState.translated && cachedTranslation ? cachedTranslation : rawPageText;

      const scanFrameHtml = pdfUrl
        ? `<iframe src="${escHtml(pdfUrl)}" style="width:100%;height:100%;min-height:420px;border:none;border-radius:8px;background:#fff;"></iframe>`
        : `<div style="padding:18px;border-radius:8px;background:#1e293b;border:1px solid #334155;">No PDF binary attached; using OCR/abstract sheets.</div>`;

      const folioCardHtml = `
        <article style="max-width:780px;width:100%;margin:0 auto;background:#f8fafc;color:#0f172a;border-radius:10px;padding:28px 34px;box-shadow:0 12px 30px rgba(0,0,0,0.35);font-size:${Math.round(15 * fontScale)}px;line-height:1.72;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid #cbd5e1;padding-bottom:10px;margin-bottom:16px;font-size:12px;color:#475569;">
            <span><strong>${escHtml(paper.authors || 'Journal Scan')}</strong>${paper.publication ? ` • ${escHtml(paper.publication)}` : ''}</span>
            <span class="pill" style="background:${paper.translationState.translated ? '#dbeafe' : '#e2e8f0'};color:#0f172a;">
              ${paper.translationState.translated ? `Translated → ${escHtml(paper.translationState.targetLang)}` : 'Original Scan Text'}
            </span>
          </div>
          <div id="folio-text-body" style="white-space:pre-wrap;margin-bottom:18px;">${escHtml(activeText)}</div>
          <details style="border-top:1px dashed #cbd5e1;padding-top:10px;">
            <summary style="cursor:pointer;font-size:12px;font-weight:700;color:#334155;">Edit Scanned / OCR Text for Page ${currentPageIdx + 1}</summary>
            <textarea id="pdf-ocr-editor" rows="5" style="width:100%;margin-top:8px;font-size:12.5px;">${escHtml(rawPageText)}</textarea>
          </details>
        </article>
      `;

      if (viewMode === 'scan') {
        canvas.innerHTML = `<div style="flex:1;min-height:460px;">${scanFrameHtml}</div>`;
      } else if (viewMode === 'split') {
        canvas.innerHTML = `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;height:100%;">
            <div style="min-height:420px;">${scanFrameHtml}</div>
            <div style="overflow:auto;">${folioCardHtml}</div>
          </div>
        `;
      } else {
        canvas.innerHTML = folioCardHtml;
      }

      const ocrEditor = canvas.querySelector('#pdf-ocr-editor');
      if (ocrEditor) {
        ocrEditor.oninput = (e) => {
          paper.ocrPages[currentPageIdx] = e.target.value;
          delete paper.translationState.cache[cacheKey];
          StudioStore.commit();
        };
      }
    }

    async function toggleTranslatePage() {
      if (busyTranslate) return;
      paper.translationState.sourceLang = srcSel.value;
      paper.translationState.targetLang = dstSel.value;

      if (paper.translationState.translated) {
        paper.translationState.translated = false;
        statusMsg = 'Showing original scanned text';
        StudioStore.commit();
        renderCanvas();
        return;
      }

      const cacheKey = getCacheKey(currentPageIdx);
      if (!paper.translationState.cache[cacheKey]) {
        busyTranslate = true;
        statusMsg = `Translating page ${currentPageIdx + 1} (${paper.translationState.sourceLang} → ${paper.translationState.targetLang})...`;
        renderCanvas();
        paper.translationState.cache[cacheKey] = await translateScannedText(
          paper.ocrPages[currentPageIdx] || '',
          paper.translationState.sourceLang,
          paper.translationState.targetLang
        );
        busyTranslate = false;
      }

      paper.translationState.translated = true;
      statusMsg = `Translated page ${currentPageIdx + 1} → ${paper.translationState.targetLang}`;
      StudioStore.saveNow();
      renderCanvas();
    }

    modal.querySelectorAll('.pdf-mode-btn').forEach((btn) => {
      btn.onclick = () => {
        viewMode = btn.dataset.mode;
        renderCanvas();
      };
    });

    srcSel.onchange = () => {
      paper.translationState.sourceLang = srcSel.value;
      paper.translationState.translated = false;
      StudioStore.commit();
      renderCanvas();
    };
    dstSel.onchange = () => {
      paper.translationState.targetLang = dstSel.value;
      paper.translationState.translated = false;
      StudioStore.commit();
      renderCanvas();
    };
    trToggleBtn.onclick = toggleTranslatePage;

    modal.querySelector('#pdf-prev-page').onclick = () => {
      if (currentPageIdx > 0) {
        currentPageIdx -= 1;
        renderCanvas();
      }
    };
    modal.querySelector('#pdf-next-page').onclick = () => {
      if (currentPageIdx < paper.ocrPages.length - 1) {
        currentPageIdx += 1;
        renderCanvas();
      }
    };
    modal.querySelector('#pdf-add-page').onclick = () => {
      paper.ocrPages.push('');
      currentPageIdx = paper.ocrPages.length - 1;
      StudioStore.commit();
      renderCanvas();
    };
    modal.querySelector('#pdf-font-dec').onclick = () => {
      fontScale = Math.max(0.8, Number((fontScale - 0.1).toFixed(2)));
      renderCanvas();
    };
    modal.querySelector('#pdf-font-inc').onclick = () => {
      fontScale = Math.min(1.5, Number((fontScale + 0.1).toFixed(2)));
      renderCanvas();
    };

    modal.querySelector('#jn-thesis').oninput = (e) => { paper.journalNotes.thesis = e.target.value; StudioStore.commit(); };
    modal.querySelector('#jn-takeaway').oninput = (e) => { paper.journalNotes.takeaway = e.target.value; StudioStore.commit(); };
    modal.querySelector('#jn-questions').oninput = (e) => { paper.journalNotes.questions = e.target.value; StudioStore.commit(); };
    modal.querySelector('#jn-synthesis').oninput = (e) => { paper.journalNotes.synthesis = e.target.value; StudioStore.commit(); };

    modal.querySelector('#pdf-copy-md').onclick = async () => {
      const md = [
        `# ${paper.title}`,
        paper.journalNotes.thesis ? `**Thesis:** ${paper.journalNotes.thesis}` : '',
        paper.journalNotes.takeaway ? `**Takeaway:** ${paper.journalNotes.takeaway}` : '',
        paper.journalNotes.synthesis ? `**Synthesis:** ${paper.journalNotes.synthesis}` : '',
        ...paper.highlights.map((h) => `> "${h.quote}" (p. ${h.page || 1})${h.note ? ` — ${h.note}` : ''}`)
      ]
        .filter(Boolean)
        .join('\n\n');
      try {
        await navigator.clipboard.writeText(md);
        statusMsg = 'Copied journal notes as Markdown';
        renderCanvas();
      } catch {}
    };

    modal.querySelector('#pdf-close').onclick = () => {
      StudioStore.saveNow();
      modal.remove();
    };

    const domCheckboxes = [...modal.querySelectorAll('.pm-dom-chk')];
    domCheckboxes.forEach((chk) => {
      chk.onchange = () => {
        const selected = domCheckboxes.filter((c) => c.checked).map((c) => c.value);
        if (selected.length > 2) {
          chk.checked = false;
          return;
        }
        paper.domains = selected.length ? selected : ['Linguistics'];
        paper.field = paper.domains[0];
        StudioStore.commit();
      };
    });

    modal.querySelector('#pm-auto-dom').onclick = () => {
      if (window.StudioScholar?.ensurePaperDomains) {
        window.StudioScholar.ensurePaperDomains(paper, true);
        domCheckboxes.forEach((chk) => {
          chk.checked = paper.domains.includes(chk.value);
        });
        StudioStore.commit();
      }
    };

    modal.querySelector('#pm-theory').oninput = (e) => { paper.theory = e.target.value; StudioStore.commit(); };
    modal.querySelector('#pm-meth').oninput = (e) => { paper.methodology = e.target.value; StudioStore.commit(); };
    modal.querySelector('#pm-feat').oninput = (e) => {
      paper.features = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
      StudioStore.commit();
    };

    const drawer = modal.querySelector('#pdf-new-hl-drawer');
    const quoteInput = modal.querySelector('#pdf-new-quote');
    const pageInput = modal.querySelector('#pdf-new-page');
    const tagInput = modal.querySelector('#pdf-new-tag');
    const noteInput = modal.querySelector('#pdf-new-note');

    async function openHighlightForm() {
      drawer.style.display = 'block';
      pageInput.value = String(currentPageIdx + 1);
      const sel = window.getSelection?.()?.toString?.().trim();
      if (sel && !quoteInput.value.trim()) {
        quoteInput.value = sel;
      } else {
        try {
          const clip = await navigator.clipboard.readText();
          if (clip && clip.trim() && !quoteInput.value.trim()) quoteInput.value = clip.trim();
        } catch {}
      }
      quoteInput.focus();
    }

    modal.querySelector('#pdf-toggle-highlight-form').onclick = openHighlightForm;
    modal.querySelector('#pdf-inline-open-hl').onclick = openHighlightForm;

    modal.querySelector('#pdf-paste-clip').onclick = async () => {
      try {
        const clip = await navigator.clipboard.readText();
        if (clip) quoteInput.value = clip.trim();
      } catch {}
    };

    modal.querySelector('#pdf-cancel-hl').onclick = () => {
      drawer.style.display = 'none';
      quoteInput.value = '';
      noteInput.value = '';
      tagInput.value = '';
    };

    modal.querySelector('#pdf-save-hl').onclick = () => {
      const quote = quoteInput.value.trim();
      if (!quote) {
        quoteInput.focus();
        return;
      }
      paper.highlights.unshift({
        id: `hl-${Date.now()}`,
        page: Number(pageInput.value) || 1,
        tag: tagInput.value.trim(),
        quote,
        note: noteInput.value.trim()
      });
      StudioStore.saveNow();
      quoteInput.value = '';
      noteInput.value = '';
      tagInput.value = '';
      drawer.style.display = 'none';
      renderHighlights();
    };

    function renderHighlights() {
      modal.querySelector('#pdf-hl-count').textContent = paper.highlights.length;
      const list = modal.querySelector('#pdf-highlights-list');
      list.innerHTML = paper.highlights.length
        ? paper.highlights
            .map(
              (h, idx) => `
          <div class="card" style="border-left:4px solid #eab308;padding:10px;margin-bottom:8px;">
            <div class="row" style="justify-content:space-between;margin-bottom:4px;">
              <span style="font-size:11.5px;color:var(--muted);font-weight:700;">Page ${h.page || 1}${h.tag ? ` • ${escHtml(h.tag)}` : ''}</span>
              <button type="button" class="btn danger hl-del" data-hidx="${idx}" style="padding:2px 7px;font-size:10.5px;">Delete</button>
            </div>
            <blockquote style="margin:6px 0;padding-left:8px;border-left:2px solid #eab308;font-style:italic;font-size:12.5px;color:var(--text);">"${escHtml(h.quote)}"</blockquote>
            <textarea data-hidx="${idx}" class="hl-note" rows="2" style="width:100%;" placeholder="Note on this quote...">${escHtml(h.note)}</textarea>
          </div>`
            )
            .join('')
        : '<p style="color:var(--muted);font-size:13px;">Select text or click <strong>+ Quote</strong> to capture journal highlights.</p>';

      list.querySelectorAll('.hl-note').forEach((ta) => {
        ta.oninput = () => {
          paper.highlights[Number(ta.dataset.hidx)].note = ta.value;
          StudioStore.commit();
        };
      });

      list.querySelectorAll('.hl-del').forEach((btn) => {
        btn.onclick = () => {
          paper.highlights.splice(Number(btn.dataset.hidx), 1);
          StudioStore.saveNow();
          renderHighlights();
        };
      });
    }

    renderCanvas();
    renderHighlights();
  }

  return { openPaperModal };
})();