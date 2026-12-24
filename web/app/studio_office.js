// web/app/studio_office.js
// Office Workspace Layer: Word-style Bidirectional Documents (with [[term]] & [@source]
// cross-page term-linking) and Excel-style Paradigm Spreadsheets.

window.StudioOffice = (() => {
  let activeDocId = null;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function ensureDocState(cl) {
    if (!Array.isArray(cl.documents)) cl.documents = [];
    if (!cl.documents.length) {
      cl.documents.push({
        id: `doc-${Date.now()}`,
        title: `${cl.name || 'Conlang'} Grammar Sketch`,
        body: `Drafting [[phonology]] and [[morphology]] notes for ${cl.name || 'Conlang'}. Cite sources with [@source-id].`,
        updatedAt: new Date().toISOString()
      });
    }
    if (!activeDocId || !cl.documents.some((d) => d.id === activeDocId)) {
      activeDocId = cl.documents[0].id;
    }
    return cl.documents.find((d) => d.id === activeDocId) || cl.documents[0];
  }

  function buildTermLookup(cl) {
    const lookup = new Map();
    const put = (key, meta) => {
      const k = String(key || '').trim().toLowerCase();
      if (k && !lookup.has(k)) lookup.set(k, meta);
    };

    for (const lx of cl.lexicon || []) {
      put(lx.form, { kind: 'lexeme', id: lx.id, label: `Lexeme: ${lx.form}` });
      put(lx.lemma, { kind: 'lexeme', id: lx.id, label: `Lemma: ${lx.lemma}` });
    }
    for (const sh of cl.spreadsheets || []) {
      put(sh.title, { kind: 'sheet', id: sh.id, label: `Spreadsheet: ${sh.title}` });
      for (const row of sh.rows || []) {
        if (row?.[0]) put(row[0], { kind: 'sheet', id: sh.id, label: `${sh.title} → ${row[0]}` });
      }
    }
    for (const e of window.KnowledgeCatalog?.BUILTIN_ENTITIES || []) {
      if (e.kind === 'Ontology Class' || e.kind === 'Linguistic Feature') {
        put(e.name, { kind: 'catalog', id: e.id, label: `Catalog: ${e.name}` });
      }
    }
    put('phonology', { kind: 'tab', tab: 'phonology', label: 'Phonology & Morphology Tab' });
    put('morphology', { kind: 'tab', tab: 'phonology', label: 'Morphology Tab' });
    put('lexicon', { kind: 'tab', tab: 'lexicon', label: 'Lexicon Tab' });
    put('language', { kind: 'tab', tab: 'langpage', label: 'Language Page' });
    return lookup;
  }

  function renderRichLinksHtml(rawText, cl) {
    const lookup = buildTermLookup(cl);
    const escaped = escapeHtml(rawText || '');
    const withSources = escaped.replace(/\[@([^\]]+)\]/g, (_, sid) => {
      const clean = sid.trim();
      return `<button type="button" class="btn ghost so-ref-btn" data-refid="${escapeHtml(clean)}" style="padding:1px 6px;font-size:11px;display:inline;">📎 @${escapeHtml(clean)}</button>`;
    });
    return withSources
      .replace(/\[\[([^\]]+)\]\]/g, (_, term) => {
        const clean = term.trim();
        const hit = lookup.get(clean.toLowerCase());
        return `<button type="button" class="btn ghost so-term-btn" data-term="${escapeHtml(clean)}" data-kind="${escapeHtml(hit?.kind || 'term')}" data-id="${escapeHtml(hit?.id || '')}" data-tab="${escapeHtml(hit?.tab || '')}" title="${escapeHtml(hit?.label || clean)}" style="padding:1px 6px;font-size:11px;display:inline;border-color:#0284c7;">🔗 ${escapeHtml(clean)}</button>`;
      })
      .replace(/\n/g, '<br/>');
  }

  function renderWordEditor(container, cl, callbacks = {}) {
    if (!container || !cl) return;
    const doc = ensureDocState(cl);
    const lp = cl.languagePage || { appliedDocIds: [], referencedSourceIds: [] };
    const isApplied = (lp.appliedDocIds || []).includes(doc.id);

    container.innerHTML = `
      <div class="grid-2" style="align-items:start;grid-template-columns:240px 1fr;">
        <div class="card" style="padding:10px;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <strong>Documents (${cl.documents.length})</strong>
            <button type="button" class="btn" id="so-new-doc" style="padding:2px 8px;font-size:11px;">+ New</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${cl.documents
              .map(
                (d) => `
              <button type="button" class="btn ${d.id === doc.id ? '' : 'ghost'} so-pick-doc" data-did="${escapeHtml(d.id)}" style="justify-content:flex-start;text-align:left;font-size:12px;">
                ${escapeHtml(d.title || d.id)}
              </button>`
              )
              .join('')}
          </div>
        </div>

        <div class="card" style="border-left:4px solid #6366f1;">
          <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <input id="so-doc-title" value="${escapeHtml(doc.title)}" style="flex:1;min-width:220px;font-weight:700;" />
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ghost" id="so-ins-term">+ [[term]]</button>
              <button type="button" class="btn ${isApplied ? 'secondary' : ''}" id="so-apply-lp">
                ${isApplied ? 'Applied to Language Page ✓' : 'Apply to Language Page'}
              </button>
              <button type="button" class="btn danger" id="so-del-doc">Delete</button>
            </div>
          </div>

          <textarea id="so-doc-body" rows="9" style="width:100%;font-family:inherit;margin-bottom:10px;">${escapeHtml(doc.body || '')}</textarea>

          <div class="card" style="padding:10px;background:var(--table-bg);margin-bottom:0;">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <strong style="font-size:12px;">Cross-Page Term-Link & Source Preview</strong>
              <span class="pill">${escapeHtml(callbacks.workspaceLabel || cl.name)}</span>
            </div>
            <div id="so-doc-preview" style="font-size:13px;line-height:1.6;">${renderRichLinksHtml(doc.body || '', cl)}</div>
          </div>
        </div>
      </div>
    `;

    const bodyArea = container.querySelector('#so-doc-body');
    const previewEl = container.querySelector('#so-doc-preview');

    const wirePreviewLinks = () => {
      const lookup = buildTermLookup(cl);
      previewEl.querySelectorAll('.so-term-btn').forEach((btn) => {
        btn.onclick = () => {
          const term = btn.dataset.term || '';
          const hit = lookup.get(term.toLowerCase());
          if (hit?.kind === 'catalog' && window.StudioTerms?.focusEntity) {
            window.StudioTerms.focusEntity(hit.id);
          } else if (hit?.kind === 'sheet' && window.StudioOffice?.renderExcelEditor) {
            window.StudioConlang?.render?.(container.closest('#workspace-view') || container.parentElement);
          } else if (window.StudioTerms?.focusEntity) {
            window.StudioTerms.focusEntity(term);
          }
        };
      });
      previewEl.querySelectorAll('.so-ref-btn').forEach((btn) => {
        btn.onclick = () => {
          const sid = btn.dataset.refid || '';
          if (window.StudioTerms?.focusEntity && window.KnowledgeCatalog?.BUILTIN_ENTITIES?.some((x) => x.id === sid)) {
            window.StudioTerms.focusEntity(sid);
          }
        };
      });
    };

    wirePreviewLinks();

    container.querySelector('#so-new-doc').onclick = () => {
      const nd = {
        id: `doc-${Date.now()}`,
        title: `Untitled Note ${cl.documents.length + 1}`,
        body: '',
        updatedAt: new Date().toISOString()
      };
      cl.documents.unshift(nd);
      activeDocId = nd.id;
      window.StudioStore?.saveNow?.();
      callbacks.onBinderChanged?.();
      renderWordEditor(container, cl, callbacks);
    };

    container.querySelectorAll('.so-pick-doc').forEach((btn) => {
      btn.onclick = () => {
        activeDocId = btn.dataset.did;
        renderWordEditor(container, cl, callbacks);
      };
    });

    container.querySelector('#so-doc-title').oninput = (e) => {
      doc.title = e.target.value;
      doc.updatedAt = new Date().toISOString();
      window.StudioStore?.commit?.();
    };

    bodyArea.oninput = (e) => {
      doc.body = e.target.value;
      doc.updatedAt = new Date().toISOString();
      previewEl.innerHTML = renderRichLinksHtml(doc.body, cl);
      wirePreviewLinks();
      window.StudioStore?.commit?.();
    };

    container.querySelector('#so-ins-term').onclick = () => {
      const start = bodyArea.selectionStart ?? bodyArea.value.length;
      const end = bodyArea.selectionEnd ?? bodyArea.value.length;
      const selected = bodyArea.value.slice(start, end) || 'term';
      const token = `[[${selected}]]`;
      bodyArea.value = bodyArea.value.slice(0, start) + token + bodyArea.value.slice(end);
      doc.body = bodyArea.value;
      previewEl.innerHTML = renderRichLinksHtml(doc.body, cl);
      wirePreviewLinks();
      window.StudioStore?.saveNow?.();
    };

    container.querySelector('#so-apply-lp').onclick = () => {
      if (!cl.languagePage) cl.languagePage = { appliedDocIds: [], appliedSpreadsheetIds: [], referencedSourceIds: [] };
      if (!Array.isArray(cl.languagePage.appliedDocIds)) cl.languagePage.appliedDocIds = [];
      if (!cl.languagePage.appliedDocIds.includes(doc.id)) {
        cl.languagePage.appliedDocIds.push(doc.id);
      }
      const refMatches = [...String(doc.body || '').matchAll(/\[@([^\]]+)\]/g)].map((m) => m[1].trim());
      if (!Array.isArray(cl.languagePage.referencedSourceIds)) cl.languagePage.referencedSourceIds = [];
      for (const r of refMatches) {
        if (!cl.languagePage.referencedSourceIds.includes(r)) cl.languagePage.referencedSourceIds.push(r);
      }
      window.StudioStore?.saveNow?.();
      renderWordEditor(container, cl, callbacks);
    };

    container.querySelector('#so-del-doc').onclick = () => {
      const idx = cl.documents.findIndex((d) => d.id === doc.id);
      if (idx < 0) return;
      cl.documents.splice(idx, 1);
      if (cl.languagePage?.appliedDocIds) {
        cl.languagePage.appliedDocIds = cl.languagePage.appliedDocIds.filter((id) => id !== doc.id);
      }
      activeDocId = cl.documents[0]?.id || null;
      window.StudioStore?.saveNow?.();
      callbacks.onBinderChanged?.();
      renderWordEditor(container, cl, callbacks);
    };
  }

  function renderExcelEditor(container, cl, preferredSheetId = null) {
    if (!container || !cl) return;
    if (!Array.isArray(cl.spreadsheets)) cl.spreadsheets = [];
    if (!cl.spreadsheets.length) {
      cl.spreadsheets.push({
        id: `sheet-${Date.now()}`,
        title: 'Paradigm Sheet',
        rows: [
          ['Category', 'Form', 'Gloss', 'Notes', 'Example'],
          ['', '', '', '', '']
        ]
      });
    }

    const sheet =
      cl.spreadsheets.find((s) => s.id === preferredSheetId) ||
      cl.spreadsheets[0];

    const cols = Math.max(2, ...(sheet.rows || []).map((r) => (r || []).length));

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #0284c7;">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
          <div class="row" style="gap:6px;">
            <select id="so-sh-sel">
              ${cl.spreadsheets.map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === sheet.id ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('')}
            </select>
            <input id="so-sh-title" value="${escapeHtml(sheet.title)}" style="font-weight:700;" />
            <button type="button" class="btn" id="so-sh-new">+ Sheet</button>
          </div>
          <div class="row" style="gap:6px;">
            <button type="button" class="btn ghost" id="so-sh-add-row">+ Row</button>
            <button type="button" class="btn secondary" id="so-sh-apply-lp">Apply to Language Page</button>
          </div>
        </div>
        <div style="overflow:auto;">
          <table>
            <tbody>
              ${(sheet.rows || [])
                .map(
                  (row, rIdx) => `
                <tr>
                  ${Array.from({ length: cols }, (_, cIdx) => `
                    <td><input class="so-cell mono" data-r="${rIdx}" data-c="${cIdx}" value="${escapeHtml(row?.[cIdx] ?? '')}" style="width:100%;min-width:110px;${rIdx === 0 ? 'font-weight:700;' : ''}" /></td>
                  `).join('')}
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector('#so-sh-sel').onchange = (e) => renderExcelEditor(container, cl, e.target.value);
    container.querySelector('#so-sh-title').oninput = (e) => { sheet.title = e.target.value; window.StudioStore?.commit?.(); };
    container.querySelector('#so-sh-new').onclick = () => {
      const ns = {
        id: `sheet-${Date.now()}`,
        title: `Sheet ${cl.spreadsheets.length + 1}`,
        rows: [['Category', 'Form', 'Gloss', 'Notes', 'Example'], ['', '', '', '', '']]
      };
      cl.spreadsheets.push(ns);
      window.StudioStore?.saveNow?.();
      renderExcelEditor(container, cl, ns.id);
    };
    container.querySelector('#so-sh-add-row').onclick = () => {
      sheet.rows.push(Array.from({ length: cols }, () => ''));
      window.StudioStore?.saveNow?.();
      renderExcelEditor(container, cl, sheet.id);
    };
    container.querySelector('#so-sh-apply-lp').onclick = () => {
      if (!cl.languagePage) cl.languagePage = { appliedDocIds: [], appliedSpreadsheetIds: [], referencedSourceIds: [] };
      if (!Array.isArray(cl.languagePage.appliedSpreadsheetIds)) cl.languagePage.appliedSpreadsheetIds = [];
      if (!cl.languagePage.appliedSpreadsheetIds.includes(sheet.id)) {
        cl.languagePage.appliedSpreadsheetIds.push(sheet.id);
      }
      window.StudioStore?.saveNow?.();
    };
    container.querySelectorAll('.so-cell').forEach((inp) => {
      inp.oninput = () => {
        const r = Number(inp.dataset.r);
        const c = Number(inp.dataset.c);
        if (!sheet.rows[r]) sheet.rows[r] = [];
        sheet.rows[r][c] = inp.value;
        window.StudioStore?.commit?.();
      };
    });
  }

  return {
    renderWordEditor,
    renderExcelEditor
  };
})();