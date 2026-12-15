// web/app/studio_conlang.js
// Constructed Language Studio: Sketch & Genealogy, Typological Features (with Linked Paradigm Spreadsheets),
// Pragmatics, Social Norms & Semiotics, Lexicon, Documents, Spreadsheets & Custom Writing System Scanner.
window.StudioConlang = (() => {
  let activeConlangId = null;
  let activeTab = 'sketch';
  let activeSpreadsheetId = null;

  function ensureConlangArrays(cl) {
    if (!Array.isArray(cl.assignedFeatures)) cl.assignedFeatures = [];
    if (!Array.isArray(cl.assignedSemiotics)) cl.assignedSemiotics = [];
    if (!Array.isArray(cl.lexicon)) cl.lexicon = [];
    if (!Array.isArray(cl.documents)) cl.documents = [];
    if (!Array.isArray(cl.spreadsheets)) cl.spreadsheets = [];
    if (!Array.isArray(cl.glyphs)) cl.glyphs = [];
    if (!cl.phonologySummary) cl.phonologySummary = '';
    if (!cl.morphosyntaxSummary) cl.morphosyntaxSummary = '';
  }

  function createLinkedSpreadsheetForFeature(cl, featureObj) {
    ensureConlangArrays(cl);
    const shortTitle = featureObj.name.replace(/^WALS\s+\d+[A-Z]?:\s*/i, '').slice(0, 36);
    const sheet = {
      id: `sheet-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: `${shortTitle} Paradigm`,
      linkedFeatureId: featureObj.id,
      rows: [
        ['Category / Environment', 'Form / Realization', 'Gloss / Function', 'Distribution / Notes', 'Example'],
        ['', '', '', '', ''],
        ['', '', '', '', '']
      ]
    };
    cl.spreadsheets.push(sheet);
    featureObj.linkedSheetId = sheet.id;
    return sheet;
  }

  function render(container) {
    const store = StudioStore.get();
    if (!store.conlangs.length) {
      store.conlangs.push({
        id: `conlang-${Date.now()}`,
        name: 'Proto-Conlang',
        genealogy: 'A priori / Typologically Grounded',
        phonologySummary: '(C)V(F/A) syllable template; sibilance & rounding harmonies.',
        morphosyntaxSummary: 'Polysynthetic VAU transitive order; proximate/obviative; switch-reference.',
        assignedFeatures: [],
        assignedSemiotics: [],
        lexicon: [],
        documents: [],
        spreadsheets: [],
        glyphs: []
      });
      StudioStore.saveNow();
    }

    if (!activeConlangId || !store.conlangs.some((c) => c.id === activeConlangId)) {
      activeConlangId = store.conlangs[0].id;
    }
    const cl = store.conlangs.find((c) => c.id === activeConlangId);
    ensureConlangArrays(cl);

    container.innerHTML = `
      <div class="row" style="margin-bottom:12px;">
        <select id="cl-sel">${store.conlangs.map((c) => `<option value="${c.id}" ${c.id === cl.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select>
        <input id="cl-name" value="${cl.name}" style="min-width:210px;font-weight:700;" />
        <button type="button" class="btn" id="cl-new">+ New Conlang</button>
        <button type="button" class="btn secondary" id="cl-save">Save Conlang</button>
      </div>
      <div class="subtabs">
        ${[
          ['sketch', 'Typological Sketch & Genealogy'],
          ['features', `Typological Features (${cl.assignedFeatures.length})`],
          ['semiotics', `🎭 Pragmatics, Social Norms & Semiotics (${cl.assignedSemiotics.length})`],
          ['lexicon', `Lexicon (${cl.lexicon.length})`],
          ['documents', 'Documents'],
          ['spreadsheets', `Spreadsheets (${cl.spreadsheets.length})`],
          ['script', 'Writing System & Glyph Scanner'],
          ['phonology', 'Phonology'],
          ['morphosyntax', 'Morphosyntax']
        ]
          .map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-ctab="${k}">${lbl}</button>`)
          .join('')}
      </div>
      <div id="cl-body"></div>
    `;

    container.querySelector('#cl-sel').onchange = (e) => { activeConlangId = e.target.value; activeSpreadsheetId = null; render(container); };
    container.querySelector('#cl-name').oninput = (e) => {
      cl.name = e.target.value;
      const opt = container.querySelector(`#cl-sel option[value="${cl.id}"]`);
      if (opt) opt.textContent = cl.name;
      StudioStore.commit();
    };
    container.querySelector('#cl-save').onclick = () => StudioStore.saveNow();
    container.querySelector('#cl-new').onclick = () => {
      const nc = {
        id: `conlang-${Date.now()}`,
        name: `Conlang ${store.conlangs.length + 1}`,
        genealogy: '',
        phonologySummary: '',
        morphosyntaxSummary: '',
        assignedFeatures: [],
        assignedSemiotics: [],
        lexicon: [],
        documents: [],
        spreadsheets: [],
        glyphs: []
      };
      store.conlangs.unshift(nc);
      activeConlangId = nc.id;
      StudioStore.saveNow();
      render(container);
    };
    container.querySelectorAll('[data-ctab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.ctab;
        render(container);
      };
    });

    const body = container.querySelector('#cl-body');

    if (activeTab === 'sketch') {
      body.innerHTML = `
        <div class="card">
          <div class="grid-2" style="margin-bottom:10px;">
            <label>Language Name <input id="sk-name" value="${cl.name}" style="width:100%;" /></label>
            <label>Genealogy / Areal Profile <input id="sk-gen" value="${cl.genealogy || ''}" style="width:100%;" /></label>
          </div>
          <label style="display:block;margin-bottom:10px;">Phonological Overview
            <textarea id="sk-phon" rows="4" style="width:100%;">${cl.phonologySummary || ''}</textarea>
          </label>
          <label style="display:block;">Morphosyntactic & Semantic Overview
            <textarea id="sk-morph" rows="5" style="width:100%;">${cl.morphosyntaxSummary || ''}</textarea>
          </label>
        </div>
      `;
      body.querySelector('#sk-name').oninput = (e) => { cl.name = e.target.value; StudioStore.commit(); };
      body.querySelector('#sk-gen').oninput = (e) => { cl.genealogy = e.target.value; StudioStore.commit(); };
      body.querySelector('#sk-phon').oninput = (e) => { cl.phonologySummary = e.target.value; StudioStore.commit(); };
      body.querySelector('#sk-morph').oninput = (e) => { cl.morphosyntaxSummary = e.target.value; StudioStore.commit(); };
    } else if (activeTab === 'features') {
      renderFeaturesTab(body, container, cl);
    } else if (activeTab === 'semiotics') {
      renderSemioticsTab(body, container, cl);
    } else if (activeTab === 'lexicon') {
      renderLexiconTab(body, cl);
    } else if (activeTab === 'documents') {
      StudioOffice.renderWordEditor(body, cl);
    } else if (activeTab === 'spreadsheets') {
      StudioOffice.renderExcelEditor(body, cl, activeSpreadsheetId);
    } else if (activeTab === 'script') {
      renderGlyphScannerTab(body, cl);
    } else if (activeTab === 'phonology') {
      body.innerHTML = `<div class="card"><h3>Phonemic Inventory, Harmony & Phonotactics</h3><textarea id="ph-ed" rows="12" style="width:100%;">${cl.phonologySummary || ''}</textarea></div>`;
      body.querySelector('#ph-ed').oninput = (e) => { cl.phonologySummary = e.target.value; StudioStore.commit(); };
    } else if (activeTab === 'morphosyntax') {
      body.innerHTML = `<div class="card"><h3>Morphosyntax, Alignment & Clause Structure</h3><textarea id="ms-ed" rows="12" style="width:100%;">${cl.morphosyntaxSummary || ''}</textarea></div>`;
      body.querySelector('#ms-ed').oninput = (e) => { cl.morphosyntaxSummary = e.target.value; StudioStore.commit(); };
    }
  }

  function renderFeaturesTab(body, outerContainer, cl) {
    const allFeatures = KnowledgeCatalog.BUILTIN_ENTITIES.filter((e) => e.kind === 'Linguistic Feature');
    const areas = ['All Fields', ...new Set(allFeatures.map((f) => f.area).filter(Boolean))];
    let areaFilter = 'All Fields';
    let searchFilter = '';

    body.innerHTML = `
      <div class="grid-2">
        <div class="card" style="max-height:74vh;overflow:auto;">
          <h3 style="margin-top:0;">Browse Typological Features by Field</h3>
          <div class="row" style="margin-bottom:10px;">
            <select id="ft-area-sel">${areas.map((a) => `<option>${a}</option>`).join('')}</select>
            <input id="ft-search" placeholder="Search phonetics, phonology, morphology, syntax..." style="flex:1;" />
          </div>
          <div id="ft-catalog-list"></div>
        </div>

        <div class="card" style="max-height:74vh;overflow:auto;">
          <h3 style="margin-top:0;">${cl.name} — Assigned Typological Profile (${cl.assignedFeatures.length})</h3>
          <div id="ft-assigned-list"></div>
        </div>
      </div>
    `;

    function drawCatalog() {
      const assignedIds = new Set(cl.assignedFeatures.map((f) => f.id));
      const filtered = allFeatures.filter((f) => {
        if (areaFilter !== 'All Fields' && f.area !== areaFilter) return false;
        if (searchFilter && !`${f.name} ${f.description} ${f.area}`.toLowerCase().includes(searchFilter)) return false;
        return true;
      });

      const host = body.querySelector('#ft-catalog-list');
      host.innerHTML = filtered
        .map((f) => {
          const isAdded = assignedIds.has(f.id);
          return `
            <div class="card" style="padding:10px;margin-bottom:8px;">
              <div class="row" style="justify-content:space-between;">
                <div><span class="pill">${f.area}</span> <strong>${f.name}</strong></div>
                <button type="button" class="btn ${isAdded ? 'secondary' : ''} add-feat-btn" data-fid="${f.id}" ${isAdded ? 'disabled' : ''}>
                  ${isAdded ? 'Added ✓' : '+ Add to Conlang'}
                </button>
              </div>
              <div style="font-size:12px;color:var(--muted);margin-top:4px;">${f.description}</div>
            </div>`;
        })
        .join('');

      host.querySelectorAll('.add-feat-btn').forEach((btn) => {
        btn.onclick = () => {
          const feat = allFeatures.find((x) => x.id === btn.dataset.fid);
          if (!feat) return;
          const entry = {
            id: feat.id,
            name: feat.name,
            area: feat.area,
            value: 'Present',
            notes: '',
            linkedSheetId: ''
          };
          cl.assignedFeatures.unshift(entry);
          StudioStore.saveNow();
          drawCatalog();
          drawAssigned();
        };
      });
    }

    function drawAssigned() {
      const host = body.querySelector('#ft-assigned-list');
      if (!cl.assignedFeatures.length) {
        host.innerHTML = `<p style="color:var(--muted);">No features added yet. Select features on the left to build ${cl.name}'s typological profile.</p>`;
        return;
      }

      host.innerHTML = cl.assignedFeatures
        .map((af, idx) => {
          const linkedSheet = cl.spreadsheets.find((s) => s.id === af.linkedSheetId);
          return `
            <div class="card" style="padding:10px;margin-bottom:10px;border-left:4px solid #38bdf8;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <div><span class="pill">${af.area}</span> <strong>${af.name}</strong></div>
                <button type="button" class="btn danger rem-af-btn" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Remove</button>
              </div>

              <div class="grid-2" style="margin-bottom:6px;">
                <label style="font-size:12px;">Parameter Value in ${cl.name}
                  <input class="af-val" data-i="${idx}" value="${(af.value || '').replace(/"/g, '"')}" style="width:100%;" />
                </label>
                <label style="font-size:12px;">Analytical / Grammatical Notes
                  <input class="af-notes" data-i="${idx}" value="${(af.notes || '').replace(/"/g, '"')}" placeholder="Distribution, conditioning, examples..." style="width:100%;" />
                </label>
              </div>

              <div class="row" style="justify-content:space-between;margin-top:6px;">
                <div class="row">
                  <label style="font-size:12px;">Linked Spreadsheet:
                    <select class="af-sheet-sel" data-i="${idx}">
                      <option value="">(None linked)</option>
                      ${cl.spreadsheets
                        .map((s) => `<option value="${s.id}" ${s.id === af.linkedSheetId ? 'selected' : ''}>${s.title}</option>`)
                        .join('')}
                    </select>
                  </label>
                  <button type="button" class="btn ghost af-create-sheet" data-i="${idx}" style="padding:4px 8px;font-size:11.5px;">+ Create & Link Paradigm Sheet</button>
                </div>
                ${
                  linkedSheet
                    ? `<button type="button" class="btn af-open-sheet" data-sid="${linkedSheet.id}" style="padding:4px 9px;font-size:11.5px;">Open Sheet →</button>`
                    : ''
                }
              </div>
            </div>`;
        })
        .join('');

      host.querySelectorAll('.af-val').forEach((el) => (el.oninput = () => { cl.assignedFeatures[Number(el.dataset.i)].value = el.value; StudioStore.commit(); }));
      host.querySelectorAll('.af-notes').forEach((el) => (el.oninput = () => { cl.assignedFeatures[Number(el.dataset.i)].notes = el.value; StudioStore.commit(); }));
      host.querySelectorAll('.af-sheet-sel').forEach((sel) => {
        sel.onchange = () => {
          cl.assignedFeatures[Number(sel.dataset.i)].linkedSheetId = sel.value;
          StudioStore.saveNow();
          drawAssigned();
        };
      });
      host.querySelectorAll('.af-create-sheet').forEach((btn) => {
        btn.onclick = () => {
          const af = cl.assignedFeatures[Number(btn.dataset.i)];
          const sheet = createLinkedSpreadsheetForFeature(cl, af);
          StudioStore.saveNow();
          activeSpreadsheetId = sheet.id;
          activeTab = 'spreadsheets';
          render(outerContainer);
        };
      });
      host.querySelectorAll('.af-open-sheet').forEach((btn) => {
        btn.onclick = () => {
          activeSpreadsheetId = btn.dataset.sid;
          activeTab = 'spreadsheets';
          render(outerContainer);
        };
      });
      host.querySelectorAll('.rem-af-btn').forEach((btn) => {
        btn.onclick = () => {
          cl.assignedFeatures.splice(Number(btn.dataset.i), 1);
          StudioStore.saveNow();
          drawCatalog();
          drawAssigned();
        };
      });
    }

    body.querySelector('#ft-area-sel').onchange = (e) => { areaFilter = e.target.value; drawCatalog(); };
    body.querySelector('#ft-search').oninput = (e) => { searchFilter = e.target.value.toLowerCase(); drawCatalog(); };

    drawCatalog();
    drawAssigned();
  }

  function renderSemioticsTab(body, outerContainer, cl) {
    const allSemiotics = KnowledgeCatalog.BUILTIN_ENTITIES.filter((e) => e.kind === 'Social Norm & Semiotics');
    const areas = ['All Domains', ...new Set(allSemiotics.map((s) => s.area).filter(Boolean))];
    let areaFilter = 'All Domains';
    let searchFilter = '';

    body.innerHTML = `
      <div class="grid-2">
        <div class="card" style="max-height:74vh;overflow:auto;">
          <h3 style="margin-top:0;">🎭 Social Norms, Cultural Behaviors & Semiotics Catalog</h3>
          <div class="row" style="margin-bottom:10px;">
            <select id="sm-area-sel">${areas.map((a) => `<option>${a}</option>`).join('')}</select>
            <input id="sm-search" placeholder="Search honorifics, taboo, Peircean icon/index, politeness..." style="flex:1;" />
          </div>
          <div id="sm-catalog-list"></div>
        </div>

        <div class="card" style="max-height:74vh;overflow:auto;">
          <h3 style="margin-top:0;">${cl.name} — Pragmatic & Socio-Semiotic Grammar (${cl.assignedSemiotics.length})</h3>
          <div id="sm-assigned-list"></div>
        </div>
      </div>
    `;

    function drawCatalog() {
      const assignedIds = new Set(cl.assignedSemiotics.map((s) => s.id));
      const filtered = allSemiotics.filter((s) => {
        if (areaFilter !== 'All Domains' && s.area !== areaFilter) return false;
        if (searchFilter && !`${s.name} ${s.description} ${s.area}`.toLowerCase().includes(searchFilter)) return false;
        return true;
      });

      const host = body.querySelector('#sm-catalog-list');
      host.innerHTML = filtered
        .map((s) => {
          const isAdded = assignedIds.has(s.id);
          return `
            <div class="card" style="padding:10px;margin-bottom:8px;">
              <div class="row" style="justify-content:space-between;">
                <div><span class="pill">${s.area}</span> <strong>${s.name}</strong></div>
                <button type="button" class="btn ${isAdded ? 'secondary' : ''} add-sem-btn" data-sid="${s.id}" ${isAdded ? 'disabled' : ''}>
                  ${isAdded ? 'Added ✓' : '+ Add to Conlang'}
                </button>
              </div>
              <div style="font-size:12px;color:var(--muted);margin-top:4px;">${s.description}</div>
            </div>`;
        })
        .join('');

      host.querySelectorAll('.add-sem-btn').forEach((btn) => {
        btn.onclick = () => {
          const item = allSemiotics.find((x) => x.id === btn.dataset.sid);
          if (!item) return;
          cl.assignedSemiotics.unshift({
            id: item.id,
            name: item.name,
            area: item.area,
            realization: 'Grammaticalized / Lexicalized',
            notes: '',
            linkedSheetId: ''
          });
          StudioStore.saveNow();
          drawCatalog();
          drawAssigned();
        };
      });
    }

    function drawAssigned() {
      const host = body.querySelector('#sm-assigned-list');
      if (!cl.assignedSemiotics.length) {
        host.innerHTML = `<p style="color:var(--muted);">No social norms, pragmatic rules, or semiotic conventions added yet. Select items on the left to document how ${cl.name} encodes social register, taboo, politeness, or multimodal signs.</p>`;
        return;
      }

      host.innerHTML = cl.assignedSemiotics
        .map((as, idx) => {
          const linkedSheet = cl.spreadsheets.find((s) => s.id === as.linkedSheetId);
          return `
            <div class="card" style="padding:10px;margin-bottom:10px;border-left:4px solid #a855f7;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <div><span class="pill">${as.area}</span> <strong>${as.name}</strong></div>
                <button type="button" class="btn danger rem-sm-btn" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Remove</button>
              </div>

              <div class="grid-2" style="margin-bottom:6px;">
                <label style="font-size:12px;">Encoding Strategy in ${cl.name}
                  <input class="sm-real" data-i="${idx}" value="${(as.realization || '').replace(/"/g, '"')}" placeholder="e.g., Honorific clitic, Avoidance register, Ideophone..." style="width:100%;" />
                </label>
                <label style="font-size:12px;">Social Context & Examples
                  <input class="sm-notes" data-i="${idx}" value="${(as.notes || '').replace(/"/g, '"')}" placeholder="Addressee constraints, ritual usage, glossed example..." style="width:100%;" />
                </label>
              </div>

              <div class="row" style="justify-content:space-between;margin-top:6px;">
                <div class="row">
                  <label style="font-size:12px;">Linked Register Table:
                    <select class="sm-sheet-sel" data-i="${idx}">
                      <option value="">(None linked)</option>
                      ${cl.spreadsheets
                        .map((s) => `<option value="${s.id}" ${s.id === as.linkedSheetId ? 'selected' : ''}>${s.title}</option>`)
                        .join('')}
                    </select>
                  </label>
                  <button type="button" class="btn ghost sm-create-sheet" data-i="${idx}" style="padding:4px 8px;font-size:11.5px;">+ Create Register Sheet</button>
                </div>
                ${
                  linkedSheet
                    ? `<button type="button" class="btn sm-open-sheet" data-sid="${linkedSheet.id}" style="padding:4px 9px;font-size:11.5px;">Open Sheet →</button>`
                    : ''
                }
              </div>
            </div>`;
        })
        .join('');

      host.querySelectorAll('.sm-real').forEach((el) => (el.oninput = () => { cl.assignedSemiotics[Number(el.dataset.i)].realization = el.value; StudioStore.commit(); }));
      host.querySelectorAll('.sm-notes').forEach((el) => (el.oninput = () => { cl.assignedSemiotics[Number(el.dataset.i)].notes = el.value; StudioStore.commit(); }));
      host.querySelectorAll('.sm-sheet-sel').forEach((sel) => {
        sel.onchange = () => {
          cl.assignedSemiotics[Number(sel.dataset.i)].linkedSheetId = sel.value;
          StudioStore.saveNow();
          drawAssigned();
        };
      });
      host.querySelectorAll('.sm-create-sheet').forEach((btn) => {
        btn.onclick = () => {
          const as = cl.assignedSemiotics[Number(btn.dataset.i)];
          const sheet = createLinkedSpreadsheetForFeature(cl, as);
          StudioStore.saveNow();
          activeSpreadsheetId = sheet.id;
          activeTab = 'spreadsheets';
          render(outerContainer);
        };
      });
      host.querySelectorAll('.sm-open-sheet').forEach((btn) => {
        btn.onclick = () => {
          activeSpreadsheetId = btn.dataset.sid;
          activeTab = 'spreadsheets';
          render(outerContainer);
        };
      });
      host.querySelectorAll('.rem-sm-btn').forEach((btn) => {
        btn.onclick = () => {
          cl.assignedSemiotics.splice(Number(btn.dataset.i), 1);
          StudioStore.saveNow();
          drawCatalog();
          drawAssigned();
        };
      });
    }

    body.querySelector('#sm-area-sel').onchange = (e) => { areaFilter = e.target.value; drawCatalog(); };
    body.querySelector('#sm-search').oninput = (e) => { searchFilter = e.target.value.toLowerCase(); drawCatalog(); };

    drawCatalog();
    drawAssigned();
  }

  function renderLexiconTab(body, cl) {
    body.innerHTML = `
      <div class="card">
        <div class="row" style="margin-bottom:10px;">
          <input id="lx-form" placeholder="Orthographic / Phonemic Form *" />
          <input id="lx-ipa" placeholder="/IPA/" />
          <input id="lx-pos" placeholder="POS / Noun Class" />
          <input id="lx-gloss" placeholder="Gloss / Definition *" style="flex:1;" />
          <button type="button" class="btn" id="lx-add">+ Add Entry</button>
        </div>
        <table>
          <thead><tr><th>Form</th><th>IPA</th><th>POS / Class</th><th>Gloss</th><th>Action</th></tr></thead>
          <tbody>
            ${cl.lexicon
              .map(
                (w, idx) => `
              <tr>
                <td><strong>${w.form}</strong></td>
                <td class="mono">${w.ipa || ''}</td>
                <td>${w.pos || ''}</td>
                <td>${w.gloss}</td>
                <td><button type="button" class="btn danger lx-del" data-i="${idx}">Delete</button></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
    body.querySelector('#lx-add').onclick = () => {
      const form = body.querySelector('#lx-form').value.trim();
      const gloss = body.querySelector('#lx-gloss').value.trim();
      if (!form || !gloss) return;
      cl.lexicon.unshift({
        form,
        ipa: body.querySelector('#lx-ipa').value.trim(),
        pos: body.querySelector('#lx-pos').value.trim(),
        gloss
      });
      StudioStore.saveNow();
      renderLexiconTab(body, cl);
    };
    body.querySelectorAll('.lx-del').forEach((b) => (b.onclick = () => { cl.lexicon.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); renderLexiconTab(body, cl); }));
  }

  function renderGlyphScannerTab(body, cl) {
    body.innerHTML = `
      <div class="card">
        <h3 style="margin-top:0;">Custom Writing System & Scanned Glyph Importer</h3>
        <div class="row" style="margin-bottom:10px;">
          <input id="gl-char" placeholder="Transliteration / IPA Value (e.g., kʼ)" />
          <input type="file" id="gl-file" accept="image/*" />
          <button type="button" class="btn" id="gl-add">Save Glyph to Font Table</button>
        </div>
        <div class="grid-3">
          ${cl.glyphs
            .map(
              (g, idx) => `
            <div class="card" style="text-align:center;">
              <img src="${g.dataUrl}" style="max-height:64px;border:1px solid var(--card-border);background:#fff;padding:4px;" />
              <div style="margin-top:6px;"><strong>${g.translit}</strong></div>
              <button type="button" class="btn danger gl-del" data-i="${idx}" style="margin-top:4px;">Delete</button>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;
    body.querySelector('#gl-add').onclick = () => {
      const translit = body.querySelector('#gl-char').value.trim();
      const file = body.querySelector('#gl-file').files?.[0];
      if (!translit || !file) return;
      const reader = new FileReader();
      reader.onload = () => {
        cl.glyphs.push({ translit, dataUrl: reader.result });
        StudioStore.saveNow();
        renderGlyphScannerTab(body, cl);
      };
      reader.readAsDataURL(file);
    };
    body.querySelectorAll('.gl-del').forEach((b) => (b.onclick = () => { cl.glyphs.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); renderGlyphScannerTab(body, cl); }));
  }

  return { render };
})();