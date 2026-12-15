// web/app/studio_project.js
// Project-isolated Annotated Bibliographies, Multi-Language Notebook, Documents, Spreadsheets & Slides
window.StudioProject = (() => {
  let activeId = null;
  let activeTab = 'notebook';

  function ensureProjectShape(proj) {
    if (!proj || typeof proj !== 'object') return proj;
    if (!Array.isArray(proj.blocks)) {
      proj.blocks = [
        {
          id: `blk-${Date.now()}`,
          lang: 'markdown',
          code: '## Research Notes\nWrite analytical notes, LaTeX, Python, R, or RDF Turtle below.',
          output: ''
        }
      ];
    }
    if (!Array.isArray(proj.documents)) proj.documents = [];
    if (!Array.isArray(proj.spreadsheets)) proj.spreadsheets = [];
    if (!Array.isArray(proj.presentations)) proj.presentations = [];
    ensureProjectBibliography(proj);
    return proj;
  }

  function ensureProjectBibliography(proj) {
    if (!Array.isArray(proj.bibliography)) {
      proj.bibliography = Array.isArray(proj.paperIds)
        ? proj.paperIds.map((pid) => ({
            paperId: pid,
            annotation: '',
            roleTag: 'Core Literature',
            addedAt: new Date().toISOString()
          }))
        : [];
    }
    return proj.bibliography;
  }

  function addPaperToProject(proj, paperId, annotation = '', roleTag = 'Core Literature') {
    const bib = ensureProjectBibliography(proj);
    if (!paperId || bib.some((entry) => entry.paperId === paperId)) return false;
    bib.unshift({
      paperId,
      annotation,
      roleTag,
      addedAt: new Date().toISOString()
    });
    return true;
  }

  function toBibtexKey(paper, idx) {
    const firstAuthor = (paper.authors || 'Anon')
      .split(/[,&]/)[0]
      .trim()
      .split(/\s+/)
      .pop()
      .replace(/[^a-zA-Z0-9]/g, '') || 'Anon';
    const yearMatch = `${paper.publication || ''} ${paper.savedAt || ''}`.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : '2026';
    const firstWord = (paper.title || 'paper')
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .trim()
      .split(/\s+/)[0] || 'work';
    return `${firstAuthor}${year}${firstWord}${idx + 1}`;
  }

  function compileProjectBibtex(proj, store) {
    const bib = ensureProjectBibliography(proj);
    return bib
      .map((entry, idx) => {
        const p = store.papers.find((x) => x.id === entry.paperId);
        if (!p) return '';
        const key = toBibtexKey(p, idx);
        const yearMatch = `${p.publication || ''} ${p.savedAt || ''}`.match(/\b(19|20)\d{2}\b/);
        const year = yearMatch ? yearMatch[0] : 'n.d.';
        const noteParts = [entry.roleTag, entry.annotation].filter(Boolean).join(' — ');
        return `@article{${key},
  title = {${(p.title || '').replace(/[{}]/g, '')}},
  author = {${(p.authors || 'Unknown').replace(/[{}]/g, '')}},
  journal = {${(p.publication || '').replace(/[{}]/g, '')}},
  year = {${year}},
  annote = {${noteParts.replace(/[{}]/g, '')}}
}`;
      })
      .filter(Boolean)
      .join('\n\n');
  }

  function render(container) {
    const store = StudioStore.get();
    if (!Array.isArray(store.projects)) store.projects = [];
    if (!store.projects.length) {
      store.projects.push({
        id: `proj-${Date.now()}`,
        title: 'Typological Research Project',
        blocks: [
          {
            id: `blk-${Date.now()}`,
            lang: 'markdown',
            code: '## Research Notes\nWrite analytical notes, LaTeX, Python, R, or RDF Turtle below.',
            output: ''
          }
        ],
        bibliography: [],
        documents: [],
        spreadsheets: [],
        presentations: []
      });
      StudioStore.saveNow();
    }

    if (!activeId || !store.projects.some((p) => p.id === activeId)) activeId = store.projects[0].id;
    const proj = ensureProjectShape(store.projects.find((p) => p.id === activeId));
    const bib = ensureProjectBibliography(proj);

    container.innerHTML = `
      <div class="row" style="margin-bottom:12px;">
        <select id="prj-sel">${store.projects.map((p) => `<option value="${p.id}" ${p.id === proj.id ? 'selected' : ''}>${p.title}</option>`).join('')}</select>
        <input id="prj-title" value="${(proj.title || '').replace(/"/g, '"')}" style="min-width:230px;font-weight:700;" />
        <button type="button" class="btn" id="prj-new">+ New Project</button>
        <button type="button" class="btn secondary" id="prj-save">Save Project</button>
      </div>
      <div class="subtabs">
        ${[
          ['notebook', 'Notebook'],
          ['bibliography', `Bibliography (${bib.length})`],
          ['find', 'Find'],
          ['documents', 'Documents'],
          ['spreadsheets', 'Spreadsheets'],
          ['presentations', 'Presentations']
        ]
          .map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-ptab="${k}">${lbl}</button>`)
          .join('')}
      </div>
      <div id="prj-body"></div>
    `;

    container.querySelector('#prj-sel').onchange = (e) => {
      activeId = e.target.value;
      render(container);
    };
    container.querySelector('#prj-title').oninput = (e) => {
      proj.title = e.target.value;
      const opt = container.querySelector(`#prj-sel option[value="${proj.id}"]`);
      if (opt) opt.textContent = proj.title;
      StudioStore.commit();
    };
    container.querySelector('#prj-save').onclick = () => StudioStore.saveNow();
    container.querySelector('#prj-new').onclick = () => {
      const np = {
        id: `proj-${Date.now()}`,
        title: `Project ${store.projects.length + 1}`,
        blocks: [{ id: `blk-${Date.now()}`, lang: 'markdown', code: '## New Project', output: '' }],
        bibliography: [],
        documents: [],
        spreadsheets: [],
        presentations: []
      };
      store.projects.unshift(np);
      activeId = np.id;
      StudioStore.saveNow();
      render(container);
    };
    container.querySelectorAll('[data-ptab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.ptab;
        render(container);
      };
    });

    const body = container.querySelector('#prj-body');

    if (activeTab === 'notebook') {
      renderNotebook(body, proj);
    } else if (activeTab === 'bibliography') {
      const assignedIds = new Set(bib.map((x) => x.paperId));
      const availableFromLibrary = (store.papers || []).filter((p) => !assignedIds.has(p.id));

      body.innerHTML = `
        <div class="card" style="border-left:4px solid #38bdf8;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">${proj.title} — Annotated Bibliography (${bib.length} ${bib.length === 1 ? 'Paper' : 'Papers'})</h3>
              <div style="font-size:12px;color:var(--muted);margin-top:2px;">
                Only papers explicitly sent to <strong>${proj.title}</strong> from your Library or Find tab appear here, with annotations scoped solely to this project.
              </div>
            </div>
            <div class="row">
              <button type="button" class="btn ghost" id="bib-goto-find">+ Find / Add New Paper</button>
              ${bib.length ? `<button type="button" class="btn secondary" id="bib-export-bibtex">Export Project BibTeX (.bib)</button>` : ''}
            </div>
          </div>

          <div class="row" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--td-border);">
            <select id="bib-lib-picker" style="flex:1;min-width:260px;">
              ${
                availableFromLibrary.length
                  ? availableFromLibrary
                      .map(
                        (p) =>
                          `<option value="${p.id}">${p.title} (${p.authors || 'Unknown Authors'})</option>`
                      )
                      .join('')
                  : '<option value="">All Library papers are already in this project (or Library is empty)</option>'
              }
            </select>
            <select id="bib-role-picker" style="width:185px;">
              <option value="Primary Empirical Source">Primary Empirical Source</option>
              <option value="Theoretical Framework">Theoretical Framework</option>
              <option value="Typological Sample">Typological Sample</option>
              <option value="Methodology / Formalism">Methodology / Formalism</option>
              <option value="Background Literature">Background Literature</option>
            </select>
            <button type="button" class="btn" id="bib-add-from-lib" ${availableFromLibrary.length ? '' : 'disabled'}>
              + Add from Library
            </button>
          </div>
        </div>

        <div id="bib-entries-host"></div>
      `;

      body.querySelector('#bib-goto-find').onclick = () => {
        activeTab = 'find';
        render(container);
      };

      const exportBtn = body.querySelector('#bib-export-bibtex');
      if (exportBtn) {
        exportBtn.onclick = () => {
          window.typologyDesktop?.exportFile({
            defaultName: `${proj.title.replace(/\W+/g, '_')}_annotated.bib`,
            content: compileProjectBibtex(proj, store),
            isBase64: false
          });
        };
      }

      body.querySelector('#bib-add-from-lib').onclick = () => {
        const pid = body.querySelector('#bib-lib-picker').value;
        const roleTag = body.querySelector('#bib-role-picker').value;
        if (!pid) return;
        addPaperToProject(proj, pid, '', roleTag);
        StudioStore.saveNow();
        render(container);
      };

      const entriesHost = body.querySelector('#bib-entries-host');
      if (!bib.length) {
        entriesHost.innerHTML = `
          <div class="card" style="text-align:center;padding:24px;">
            <p style="margin:0 0 10px 0;color:var(--muted);">
              This project's bibliography is currently empty. Select a paper from your <strong>Library</strong> above or switch to the <strong>Find</strong> tab to search Google Scholar and attach papers directly to <strong>${proj.title}</strong>.
            </p>
          </div>`;
        return;
      }

      entriesHost.innerHTML = bib
        .map((entry, idx) => {
          const p = (store.papers || []).find((x) => x.id === entry.paperId);
          if (!p) {
            return `
              <div class="card" style="padding:12px;">
                <div class="row" style="justify-content:space-between;">
                  <span style="color:var(--muted);">[Paper deleted from global Library: <code>${entry.paperId}</code>]</span>
                  <button type="button" class="btn danger bib-rem-entry" data-idx="${idx}">Remove Entry</button>
                </div>
              </div>`;
          }

          return `
            <div class="card" style="border-left:4px solid #0284c7;">
              <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                <strong style="font-size:15px;color:var(--heading-color);">${p.title}</strong>
                <div class="row" style="gap:6px;">
                  <span class="pill">${p.field || 'Syntax'}</span>
                  <button type="button" class="btn secondary bib-open-pdf" data-pid="${p.id}">Open Scanned PDF & Quotes</button>
                  <button type="button" class="btn danger bib-rem-entry" data-idx="${idx}" title="Remove from this project only (keeps paper in global Library)">Remove from Project</button>
                </div>
              </div>

              <div style="font-size:12px;color:var(--muted);margin-bottom:6px;">
                ${p.authors || 'Unknown Authors'} • ${p.publication || ''}
              </div>

              ${p.snippet ? `<p style="font-size:12.5px;margin:6px 0;color:var(--text);">${p.snippet}</p>` : ''}

              <div class="grid-2" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--td-border);">
                <label style="font-size:12px;">Role in <strong>${proj.title}</strong>
                  <select class="bib-role-sel" data-idx="${idx}" style="width:100%;margin-top:3px;">
                    ${[
                      'Primary Empirical Source',
                      'Theoretical Framework',
                      'Typological Sample',
                      'Methodology / Formalism',
                      'Background Literature'
                    ]
                      .map((r) => `<option value="${r}" ${entry.roleTag === r ? 'selected' : ''}>${r}</option>`)
                      .join('')}
                  </select>
                </label>
                <div style="font-size:12px;">
                  <strong>PDF Quote Highlights (${(p.highlights || []).length}):</strong>
                  <div style="margin-top:4px;max-height:74px;overflow:auto;font-size:11.5px;color:var(--muted);">
                    ${
                      (p.highlights || []).length
                        ? p.highlights.map((h) => `<div>“${h.quote}” <em>(p. ${h.page || 1})</em></div>`).join('')
                        : 'No PDF quote highlights saved yet.'
                    }
                  </div>
                </div>
              </div>

              <label style="display:block;font-size:12px;margin-top:8px;">
                Project-Specific Annotated Bibliography Note (for <strong>${proj.title}</strong>):
                <textarea class="bib-ann-ta" data-idx="${idx}" rows="3" style="width:100%;margin-top:4px;" placeholder="Summarize how this source informs ${proj.title}, key arguments, empirical claims, or counterexamples...">${entry.annotation || ''}</textarea>
              </label>
            </div>`;
        })
        .join('');

      entriesHost.querySelectorAll('.bib-open-pdf').forEach((btn) => {
        btn.onclick = () => StudioPdfReader.openPaperModal(btn.dataset.pid);
      });

      entriesHost.querySelectorAll('.bib-role-sel').forEach((sel) => {
        sel.onchange = () => {
          bib[Number(sel.dataset.idx)].roleTag = sel.value;
          StudioStore.commit();
        };
      });

      entriesHost.querySelectorAll('.bib-ann-ta').forEach((ta) => {
        ta.oninput = () => {
          bib[Number(ta.dataset.idx)].annotation = ta.value;
          StudioStore.commit();
        };
      });

      entriesHost.querySelectorAll('.bib-rem-entry').forEach((btn) => {
        btn.onclick = () => {
          bib.splice(Number(btn.dataset.idx), 1);
          StudioStore.saveNow();
          render(container);
        };
      });
    } else if (activeTab === 'find') {
      StudioScholar.renderFindPapers(body, {
        targetProjectId: proj.id,
        onPaperAttached: () => {
          activeTab = 'bibliography';
          render(container);
        }
      });
    } else if (activeTab === 'documents') {
      StudioOffice.renderWordEditor(body, proj);
    } else if (activeTab === 'spreadsheets') {
      StudioOffice.renderExcelEditor(body, proj);
    } else if (activeTab === 'presentations') {
      StudioOffice.renderPowerPointEditor(body, proj);
    }
  }

  function renderNotebook(container, proj) {
    ensureProjectShape(proj);

    container.innerHTML = `
      <div class="row" style="margin-bottom:10px;">
        <button type="button" class="btn" id="nb-add-md">+ Markdown</button>
        <button type="button" class="btn" id="nb-add-tex">+ LaTeX</button>
        <button type="button" class="btn" id="nb-add-py">+ Python</button>
        <button type="button" class="btn" id="nb-add-r">+ R</button>
        <button type="button" class="btn" id="nb-add-ttl">+ RDF Turtle</button>
        <button type="button" class="btn secondary" id="nb-visual-tree">Visual Syntax / RRG / AVM Builder</button>
      </div>
      <div id="nb-blocks"></div>
    `;

    const addBlock = (lang, starter) => {
      proj.blocks.push({ id: `blk-${Date.now()}`, lang, code: starter, output: '' });
      StudioStore.saveNow();
      renderNotebook(container, proj);
    };

    container.querySelector('#nb-add-md').onclick = () => addBlock('markdown', '### Analytical Note\n');
    container.querySelector('#nb-add-tex').onclick = () => addBlock('latex', StudioLatex.LATEX_SNIPPETS.gloss);
    container.querySelector('#nb-add-py').onclick = () => addBlock('python', 'import math\nprint("Python environment active:", math.pi)');
    container.querySelector('#nb-add-r').onclick = () => addBlock('r', 'df <- data.frame(order=c("SOV","SVO","VSO"), count=c(565,488,95))\nprint(summary(df))');
    container.querySelector('#nb-add-ttl').onclick = () => addBlock('turtle', '@prefix : <http://typologyindex.org/ont#> .\n@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .\n:Proximate a rdfs:Class .');
    container.querySelector('#nb-visual-tree').onclick = () => {
      StudioLatex.openVisualStructureBuilder((tex) => addBlock('latex', tex));
    };

    const host = container.querySelector('#nb-blocks');
    host.innerHTML = proj.blocks
      .map(
        (b, idx) => `
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;">
          <span class="pill">${(b.lang || 'markdown').toUpperCase()} CELL #${idx + 1}</span>
          <div class="row">
            <button type="button" class="btn run-blk" data-i="${idx}">Run Cell</button>
            ${b.lang === 'r' ? `<button type="button" class="btn secondary open-rstudio" data-i="${idx}">Open in RStudio</button>` : ''}
            <button type="button" class="btn danger del-blk" data-i="${idx}">Delete</button>
          </div>
        </div>
        <textarea class="mono blk-code" data-i="${idx}" rows="5" style="width:100%;">${b.code || ''}</textarea>
        <pre class="mono blk-out" data-i="${idx}" style="background:#0b1324;color:#a7f3d0;padding:8px;border-radius:4px;margin-top:6px;white-space:pre-wrap;">${b.output || '(No output yet)'}</pre>
      </div>`
      )
      .join('');

    host.querySelectorAll('.blk-code').forEach((ta) => {
      StudioLatex.attachShortcuts(ta);
      ta.oninput = () => {
        proj.blocks[Number(ta.dataset.i)].code = ta.value;
        StudioStore.commit();
      };
    });

    host.querySelectorAll('.del-blk').forEach((btn) => {
      btn.onclick = () => {
        proj.blocks.splice(Number(btn.dataset.i), 1);
        StudioStore.saveNow();
        renderNotebook(container, proj);
      };
    });

    host.querySelectorAll('.open-rstudio').forEach((btn) => {
      btn.onclick = async () => {
        const blk = proj.blocks[Number(btn.dataset.i)];
        const res = await window.typologyDesktop?.openInRStudio({ code: blk.code, filename: `${proj.id}_cell.R` });
        if (!res?.ok) alert(res?.error || 'RStudio not available.');
      };
    });

    host.querySelectorAll('.run-blk').forEach((btn) => {
      btn.onclick = async () => {
        const i = Number(btn.dataset.i);
        const blk = proj.blocks[i];
        const outEl = host.querySelector(`.blk-out[data-i="${i}"]`);
        outEl.textContent = 'Running...';
        if (blk.lang === 'python') {
          blk.output = await StudioCodeRunner.runPython(blk.code);
        } else if (blk.lang === 'r') {
          blk.output = await StudioCodeRunner.runR(blk.code);
        } else if (blk.lang === 'turtle') {
          blk.output = await StudioCodeRunner.runTurtle(blk.code);
        } else {
          blk.output = `Rendered ${(blk.lang || 'markdown').toUpperCase()} block (${(blk.code || '').length} chars).`;
        }
        outEl.textContent = blk.output;
        StudioStore.commit();
      };
    });
  }

  return { render, addPaperToProject, ensureProjectBibliography };
})();