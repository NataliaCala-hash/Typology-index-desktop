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

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function openPaperModal(paperId) {
    const store = StudioStore.get();
    const paper = store.papers.find((p) => p.id === paperId);
    if (!paper) return;
    if (!Array.isArray(paper.highlights)) paper.highlights = [];
    if (window.StudioScholar?.ensurePaperDomains) {
      window.StudioScholar.ensurePaperDomains(paper);
    } else if (!Array.isArray(paper.domains) || !paper.domains.length) {
      paper.domains = ['Linguistics'];
    }

    const origin = window.location.origin && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'http://127.0.0.1:48921';

    const pdfUrl = paper.pdfPath
      ? `${origin}/user-files/scholar_papers/${encodeURIComponent(paper.pdfPath.split(/[\\/]/).pop())}`
      : (paper.pdfUrl || '');

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box">
        <div id="topbar">
          <strong style="max-width:65%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(paper.title)}</strong>
          <div class="row">
            <button type="button" class="btn" id="pdf-toggle-highlight-form">+ Add Quote Highlight & Note</button>
            <button type="button" class="btn danger" id="pdf-close">Close</button>
          </div>
        </div>
        <div style="flex:1;display:grid;grid-template-columns:2fr 1.15fr;overflow:hidden;">
          <div style="background:#1e293b;display:flex;flex-direction:column;">
            ${pdfUrl
              ? `<iframe src="${escHtml(pdfUrl)}" style="width:100%;height:100%;border:none;"></iframe>`
              : `<div class="card" style="margin:20px;"><h3>Abstract / Snippet</h3><p>${escHtml(paper.snippet || 'No PDF attached to this record.')}</p></div>`}
          </div>
          <div style="overflow:auto;padding:16px;border-left:1px solid var(--card-border);background:var(--modal-bg);color:var(--text);">
            <div class="row" style="justify-content:space-between;margin-bottom:8px;">
              <h3 style="margin:0;color:var(--heading-color);">Domain Classification (Up to 2 Tags)</h3>
              <button type="button" class="btn ghost" id="pm-auto-dom" style="padding:3px 8px;font-size:11px;">Re-Auto-Detect</button>
            </div>
            <div class="grid-2" style="margin-bottom:10px;padding:8px;border:1px solid var(--card-border);border-radius:6px;background:var(--table-bg);">
              ${DOMAINS.map(
                (d) => `
                <label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="checkbox" class="pm-dom-chk" value="${d}" ${paper.domains.includes(d) ? 'checked' : ''} />
                  <span>${d}</span>
                </label>`
              ).join('')}
            </div>

            <div class="grid-2" style="margin-bottom:12px;">
              <label>Theory / Approach
                <input id="pm-theory" value="${escHtml(paper.theory)}" style="width:100%;margin-top:3px;" />
              </label>
              <label>Methodology
                <input id="pm-meth" value="${escHtml(paper.methodology)}" style="width:100%;margin-top:3px;" />
              </label>
              <label style="grid-column:1 / -1;">Keywords / Features (comma-separated)
                <input id="pm-feat" value="${escHtml((paper.features || []).join(', '))}" style="width:100%;margin-top:3px;" />
              </label>
            </div>

            <div id="pdf-new-hl-drawer" class="card" style="display:none;border-left:4px solid #eab308;padding:12px;margin-bottom:12px;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <strong>New Quote Highlight</strong>
                <button type="button" class="btn ghost" id="pdf-paste-clip" style="padding:3px 8px;font-size:11.5px;">Paste from Clipboard</button>
              </div>
              <label style="display:block;font-size:12px;margin-bottom:6px;">Quoted Passage from PDF
                <textarea id="pdf-new-quote" rows="3" style="width:100%;margin-top:3px;" placeholder="Copy text from the PDF on the left (Ctrl+C) and paste it here..."></textarea>
              </label>
              <div class="grid-2" style="margin-bottom:8px;">
                <label style="font-size:12px;">Page Number
                  <input id="pdf-new-page" type="number" min="1" value="1" style="width:100%;margin-top:3px;" />
                </label>
                <label style="font-size:12px;">Analytical Tag
                  <input id="pdf-new-tag" placeholder="e.g. Alignment, Ontology, Econometrics..." style="width:100%;margin-top:3px;" />
                </label>
              </div>
              <label style="display:block;font-size:12px;margin-bottom:8px;">Analytical Note
                <textarea id="pdf-new-note" rows="2" style="width:100%;margin-top:3px;" placeholder="Write your note on this passage..."></textarea>
              </label>
              <div class="row" style="justify-content:flex-end;">
                <button type="button" class="btn ghost" id="pdf-cancel-hl">Cancel</button>
                <button type="button" class="btn" id="pdf-save-hl">Save Highlight & Note</button>
              </div>
            </div>

            <hr style="border-color:var(--card-border);" />
            <div class="row" style="justify-content:space-between;margin-bottom:8px;">
              <h3 style="margin:0;color:var(--heading-color);">Quote Highlights & Notes (<span id="pdf-hl-count">${paper.highlights.length}</span>)</h3>
              <button type="button" class="btn" id="pdf-inline-open-hl" style="padding:4px 9px;font-size:11.5px;">+ New Quote</button>
            </div>
            <div id="pdf-highlights-list"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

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
      try {
        const clip = await navigator.clipboard.readText();
        if (clip && clip.trim() && !quoteInput.value.trim()) {
          quoteInput.value = clip.trim();
        }
      } catch {}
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
        : '<p style="color:var(--muted);font-size:13px;">Highlight and copy any text from the PDF on the left (<code>Ctrl+C</code>), then click <strong>+ Add Quote Highlight & Note</strong> above.</p>';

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

    renderHighlights();
  }

  return { openPaperModal };
})();