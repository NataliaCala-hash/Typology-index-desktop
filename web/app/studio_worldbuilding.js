// web/app/studio_worldbuilding.js
// Comprehensive Worldbuilding Studio: Overview & Cosmology, Visual Cartography & Map Creator,
// Polities & Factions (Linked to Conlangs), Historical Timeline, Gazetteer & Biomes,
// Culture & Institutions, Social Norms & Semiotics Catalog Integration, Lore Documents,
// and World Tables / Spreadsheets (with LaTeX export, no Language Page apply controls).
window.StudioWorldbuilding = (() => {
  let activeWorldId = null;
  let activeTab = 'overview';
  let activeSpreadsheetId = null;

  function ensureWorldShape(w) {
    if (!w || typeof w !== 'object') return w;
    if (!w.name) w.name = 'Aethelgard';
    if (!w.genre) w.genre = 'Anthropological & Linguistic Speculative World';
    if (!w.calendarSystem) w.calendarSystem = 'Solar-Lunar 12-Month Reckoning (Year 0 = Treaty of Oakhaven)';
    if (!w.cosmology) w.cosmology = '';
    if (!w.summary) w.summary = '';
    if (!w.mapData && window.VisualMapStudio?.createDefaultMapData) {
      w.mapData = window.VisualMapStudio.createDefaultMapData(w.name);
    }
    if (!Array.isArray(w.factions)) w.factions = [];
    if (!Array.isArray(w.timeline)) w.timeline = [];
    if (!Array.isArray(w.gazetteer)) w.gazetteer = [];
    if (!Array.isArray(w.cultures)) w.cultures = [];
    if (!Array.isArray(w.socialSemiotics)) w.socialSemiotics = [];
    if (!Array.isArray(w.documents)) w.documents = [];
    if (!Array.isArray(w.spreadsheets)) w.spreadsheets = [];
    if (window.StudioOffice?.ensureWorkspaceBinder) {
      window.StudioOffice.ensureWorkspaceBinder(w);
    } else if (!w.binder || typeof w.binder !== 'object') {
      w.binder = { tags: [], itemTags: {} };
    }
    return w;
  }

  function syncActiveSpreadsheetId(world) {
    if (!Array.isArray(world?.spreadsheets) || !world.spreadsheets.length) {
      activeSpreadsheetId = null;
      return;
    }
    if (!activeSpreadsheetId || !world.spreadsheets.some((s) => s.id === activeSpreadsheetId)) {
      activeSpreadsheetId = world.spreadsheets[0].id;
    }
  }

  function syncWorldBinderUi(container, world) {
    const tagPill = container.querySelector('#wb-btag-count');
    if (tagPill) tagPill.textContent = `${world.binder?.tags?.length || 0} Binder Tags`;
    const docTab = container.querySelector('[data-wtab="documents"]');
    if (docTab) docTab.textContent = `📜 Lore & Encyclopedia Docs (${(world.documents || []).length})`;
    const sheetTab = container.querySelector('[data-wtab="spreadsheets"]');
    if (sheetTab) sheetTab.textContent = `📊 World Tables & LaTeX (${(world.spreadsheets || []).length})`;
  }

  function render(container) {
    const store = StudioStore.get();
    if (!Array.isArray(store.worlds)) store.worlds = [];
    if (!store.worlds.length) {
      store.worlds.push(
        ensureWorldShape({
          id: `world-${Date.now()}`,
          name: 'Aethelgard & The Inland Sea',
          genre: 'Historical-Linguistic & Anthropological Worldbuilding',
          calendarSystem: '360-Day Imperial Reckoning (After Foundation — AF)',
          summary: 'A maritime and riverine world where polities, trade guilds, and liturgical orders are stratified by classical and vernacular languages.',
          cosmology: 'Grounded physical geography with monsoon sea lanes, river-valley irrigation states, and steppe-highland confederations.',
          factions: [
            {
              id: `fac-${Date.now()}-1`,
              name: 'Dominion of Valen',
              polityType: 'Riverine Bureaucratic Empire',
              capital: 'Oakhaven',
              conlangId: store.conlangs?.[0]?.id || '',
              notes: 'Centralized river-valley state administering census records and maritime tariffs.'
            }
          ],
          timeline: [
            {
              id: `evt-${Date.now()}-1`,
              year: '0 AF',
              era: 'Imperial Era',
              title: 'Treaty of Oakhaven',
              summary: 'Unification of the lower Syr valley provinces and codification of the Imperial chancery script.'
            }
          ],
          gazetteer: [
            {
              id: `gaz-${Date.now()}-1`,
              name: 'River Syr Basin',
              biome: 'Temperate Alluvial Floodplain',
              polity: 'Dominion of Valen',
              notes: 'Fertile agricultural heartland connecting highland mines to the Inland Sea.'
            }
          ],
          cultures: [
            {
              id: `cul-${Date.now()}-1`,
              name: 'Valenic Chancery Tradition',
              domain: 'Law, Literacy & Kinship',
              notes: 'Matrilineal clan houses paired with diglossic scribal education.'
            }
          ],
          socialSemiotics: [
            {
              id: `wsem-${Date.now()}-1`,
              catalogId: 'sem-diglossia',
              name: 'Diglossia & High (H) vs. Low (L) Functional Domains (Ferguson)',
              area: 'Pragmatics & Interaction',
              polity: 'Dominion of Valen',
              enforcement: 'Chancery & Temple Orthodoxy',
              manifestation: 'Classical High Valenic is mandatory in courts, treaties, and river-lock decrees, while regional vernaculars are spoken in markets.'
            }
          ],
          documents: [],
          spreadsheets: []
        })
      );
      StudioStore.saveNow();
    }

    if (!activeWorldId || !store.worlds.some((w) => w.id === activeWorldId)) {
      activeWorldId = store.worlds[0].id;
    }
    const world = ensureWorldShape(store.worlds.find((w) => w.id === activeWorldId));
    syncActiveSpreadsheetId(world);

    const badge = document.getElementById('badge-worlds');
    if (badge) badge.textContent = store.worlds.length;

    container.innerHTML = `
      <div class="row" style="margin-bottom:12px;justify-content:space-between;">
        <div class="row">
          <select id="wb-world-sel" style="min-width:230px;font-weight:700;">
            ${store.worlds.map((w) => `<option value="${w.id}" ${w.id === world.id ? 'selected' : ''}>${w.name}</option>`).join('')}
          </select>
          <input id="wb-world-name" value="${(world.name || '').replace(/"/g, '"')}" style="min-width:230px;font-weight:700;" />
          <button type="button" class="btn" id="wb-new-world">+ New World</button>
          <button type="button" class="btn secondary" id="wb-save-world">Save World</button>
        </div>
        <div class="row" style="gap:8px;">
          <span class="pill" id="wb-btag-count">${world.binder?.tags?.length || 0} Binder Tags</span>
          ${store.worlds.length > 1 ? `<button type="button" class="btn danger" id="wb-del-world">Delete World</button>` : ''}
        </div>
      </div>

      <div class="subtabs">
        ${[
          ['overview', '🌍 Overview & Cosmology'],
          ['map', '🗺️ Visual Map Creator'],
          ['factions', `👑 Polities & Factions (${world.factions.length})`],
          ['timeline', `⏳ History & Timeline (${world.timeline.length})`],
          ['gazetteer', `🧭 Geography & Gazetteer (${world.gazetteer.length})`],
          ['cultures', `🏛️ Culture & Institutions (${world.cultures.length})`],
          ['semiotics', `🎭 Social Norms & Semiotics (${world.socialSemiotics.length})`],
          ['documents', `📜 Lore & Encyclopedia Docs (${world.documents.length})`],
          ['spreadsheets', `📊 World Tables & LaTeX (${world.spreadsheets.length})`]
        ]
          .map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-wtab="${k}">${lbl}</button>`)
          .join('')}
      </div>

      <div id="wb-body"></div>
    `;

    container.querySelector('#wb-world-sel').onchange = (e) => {
      activeWorldId = e.target.value;
      activeSpreadsheetId = null;
      render(container);
    };
    container.querySelector('#wb-world-name').oninput = (e) => {
      world.name = e.target.value;
      const opt = container.querySelector(`#wb-world-sel option[value="${world.id}"]`);
      if (opt) opt.textContent = world.name;
      StudioStore.commit();
    };
    container.querySelector('#wb-save-world').onclick = () => StudioStore.saveNow();
    container.querySelector('#wb-new-world').onclick = () => {
      const nw = ensureWorldShape({
        id: `world-${Date.now()}`,
        name: `New World ${store.worlds.length + 1}`
      });
      store.worlds.unshift(nw);
      activeWorldId = nw.id;
      activeSpreadsheetId = null;
      StudioStore.saveNow();
      render(container);
    };
    const delBtn = container.querySelector('#wb-del-world');
    if (delBtn) {
      delBtn.onclick = () => {
        store.worlds = store.worlds.filter((w) => w.id !== world.id);
        activeWorldId = store.worlds[0].id;
        activeSpreadsheetId = null;
        StudioStore.saveNow();
        render(container);
      };
    }

    container.querySelectorAll('[data-wtab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.wtab;
        render(container);
      };
    });

    const body = container.querySelector('#wb-body');

    if (activeTab === 'overview') {
      const mapMarkersCount = world.mapData?.markers?.length || 0;
      const mapBordersCount = world.mapData?.lines?.length || 0;

      body.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:10px;">
            <h3 style="margin:0;">${world.name} — World Bible & Structural Overview</h3>
            <div class="row">
              <span class="pill">${mapMarkersCount} Map Settlements</span>
              <span class="pill">${mapBordersCount} Borders & Divisions</span>
              <span class="pill">${world.factions.length} Polities</span>
              <span class="pill">${world.socialSemiotics.length} Social Norms & Semiotics</span>
              <button type="button" class="btn" id="ov-open-map">🗺️ Open Visual Map Creator →</button>
            </div>
          </div>

          <div class="grid-2" style="margin-bottom:10px;">
            <label>Genre / Framing
              <input id="wb-genre" value="${(world.genre || '').replace(/"/g, '"')}" style="width:100%;margin-top:3px;" />
            </label>
            <label>Calendar & Epoch Reckoning
              <input id="wb-cal" value="${(world.calendarSystem || '').replace(/"/g, '"')}" style="width:100%;margin-top:3px;" />
            </label>
          </div>

          <label style="display:block;margin-bottom:10px;">High-Level World Premise & Geopolitical Summary
            <textarea id="wb-summary" rows="4" style="width:100%;margin-top:3px;">${world.summary || ''}</textarea>
          </label>

          <label style="display:block;">Cosmology, Natural Laws & Metaphysical / Technological Baseline
            <textarea id="wb-cosmo" rows="4" style="width:100%;margin-top:3px;">${world.cosmology || ''}</textarea>
          </label>
        </div>
      `;

      body.querySelector('#ov-open-map').onclick = () => {
        activeTab = 'map';
        render(container);
      };
      body.querySelector('#wb-genre').oninput = (e) => { world.genre = e.target.value; StudioStore.commit(); };
      body.querySelector('#wb-cal').oninput = (e) => { world.calendarSystem = e.target.value; StudioStore.commit(); };
      body.querySelector('#wb-summary').oninput = (e) => { world.summary = e.target.value; StudioStore.commit(); };
      body.querySelector('#wb-cosmo').oninput = (e) => { world.cosmology = e.target.value; StudioStore.commit(); };
    } else if (activeTab === 'map') {
      window.VisualMapStudio.renderEmbeddedEditor(body, world, () => StudioStore.commit());
    } else if (activeTab === 'factions') {
      const conlangs = store.conlangs || [];
      body.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">Polities, Empires, City-States & Factions</h3>
            <button type="button" class="btn" id="fac-add">+ Add Polity / Faction</button>
          </div>
          <div id="fac-list">
            ${
              world.factions.length
                ? world.factions
                    .map(
                      (f, idx) => `
                  <div class="card" style="border-left:4px solid #dc2626;padding:12px;">
                    <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                      <input class="fac-name" data-i="${idx}" value="${(f.name || '').replace(/"/g, '"')}" style="font-weight:700;width:240px;" placeholder="Polity / Faction Name" />
                      <button type="button" class="btn danger fac-del" data-i="${idx}">Remove</button>
                    </div>
                    <div class="grid-3" style="margin-bottom:6px;">
                      <label style="font-size:12px;">Government / Structure
                        <input class="fac-type" data-i="${idx}" value="${(f.polityType || '').replace(/"/g, '"')}" style="width:100%;" />
                      </label>
                      <label style="font-size:12px;">Capital / Seat
                        <input class="fac-cap" data-i="${idx}" value="${(f.capital || '').replace(/"/g, '"')}" style="width:100%;" />
                      </label>
                      <label style="font-size:12px;">Primary Conlang
                        <select class="fac-lang" data-i="${idx}" style="width:100%;">
                          <option value="">(None linked)</option>
                          ${conlangs.map((cl) => `<option value="${cl.id}" ${f.conlangId === cl.id ? 'selected' : ''}>${cl.name}</option>`).join('')}
                        </select>
                      </label>
                    </div>
                    <textarea class="fac-notes" data-i="${idx}" rows="2" style="width:100%;" placeholder="Territory, economy, diplomatic stance, social hierarchy...">${f.notes || ''}</textarea>
                  </div>`
                    )
                    .join('')
                : '<p style="color:var(--muted);">No polities or factions defined yet.</p>'
            }
          </div>
        </div>
      `;

      body.querySelector('#fac-add').onclick = () => {
        world.factions.unshift({
          id: `fac-${Date.now()}`,
          name: `Polity ${world.factions.length + 1}`,
          polityType: 'Sovereign Kingdom / Republic',
          capital: '',
          conlangId: '',
          notes: ''
        });
        StudioStore.saveNow();
        render(container);
      };
      body.querySelectorAll('.fac-name').forEach((el) => (el.oninput = () => { world.factions[Number(el.dataset.i)].name = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.fac-type').forEach((el) => (el.oninput = () => { world.factions[Number(el.dataset.i)].polityType = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.fac-cap').forEach((el) => (el.oninput = () => { world.factions[Number(el.dataset.i)].capital = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.fac-lang').forEach((el) => (el.onchange = () => { world.factions[Number(el.dataset.i)].conlangId = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.fac-notes').forEach((el) => (el.oninput = () => { world.factions[Number(el.dataset.i)].notes = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.fac-del').forEach((btn) => (btn.onclick = () => { world.factions.splice(Number(btn.dataset.i), 1); StudioStore.saveNow(); render(container); }));
    } else if (activeTab === 'timeline') {
      body.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">Historical Timeline & Era Chronology</h3>
            <button type="button" class="btn" id="tl-add">+ Add Historical Event</button>
          </div>
          ${
            world.timeline.length
              ? world.timeline
                  .map(
                    (ev, idx) => `
                <div class="card" style="border-left:4px solid #eab308;padding:12px;">
                  <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                    <div class="row" style="flex:1;">
                      <input class="tl-year mono" data-i="${idx}" value="${(ev.year || '').replace(/"/g, '"')}" style="width:110px;font-weight:700;" placeholder="Year" />
                      <input class="tl-era" data-i="${idx}" value="${(ev.era || '').replace(/"/g, '"')}" style="width:160px;" placeholder="Era / Age" />
                      <input class="tl-title" data-i="${idx}" value="${(ev.title || '').replace(/"/g, '"')}" style="flex:1;font-weight:700;" placeholder="Event Title" />
                    </div>
                    <button type="button" class="btn danger tl-del" data-i="${idx}">Remove</button>
                  </div>
                  <textarea class="tl-sum" data-i="${idx}" rows="2" style="width:100%;" placeholder="Historical causes, key actors, and geopolitical consequences...">${ev.summary || ''}</textarea>
                </div>`
                  )
                  .join('')
              : '<p style="color:var(--muted);">No historical events recorded yet.</p>'
          }
        </div>
      `;

      body.querySelector('#tl-add').onclick = () => {
        world.timeline.push({ id: `evt-${Date.now()}`, year: '100 AF', era: 'Imperial Era', title: 'New Event', summary: '' });
        StudioStore.saveNow();
        render(container);
      };
      body.querySelectorAll('.tl-year').forEach((el) => (el.oninput = () => { world.timeline[Number(el.dataset.i)].year = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.tl-era').forEach((el) => (el.oninput = () => { world.timeline[Number(el.dataset.i)].era = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.tl-title').forEach((el) => (el.oninput = () => { world.timeline[Number(el.dataset.i)].title = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.tl-sum').forEach((el) => (el.oninput = () => { world.timeline[Number(el.dataset.i)].summary = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.tl-del').forEach((btn) => (btn.onclick = () => { world.timeline.splice(Number(btn.dataset.i), 1); StudioStore.saveNow(); render(container); }));
    } else if (activeTab === 'gazetteer') {
      body.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">Geography, Biomes & Settlement Gazetteer</h3>
            <div class="row">
              <button type="button" class="btn secondary" id="gz-sync-map">🔄 Sync Settlements from Map Markers</button>
              <button type="button" class="btn" id="gz-add">+ Add Gazetteer Entry</button>
            </div>
          </div>
          ${
            world.gazetteer.length
              ? world.gazetteer
                  .map(
                    (g, idx) => `
                <div class="card" style="border-left:4px solid #059669;padding:12px;">
                  <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                    <div class="row" style="flex:1;">
                      <input class="gz-name" data-i="${idx}" value="${(g.name || '').replace(/"/g, '"')}" style="font-weight:700;width:220px;" placeholder="Location / Region Name" />
                      <input class="gz-biome" data-i="${idx}" value="${(g.biome || '').replace(/"/g, '"')}" style="width:200px;" placeholder="Biome / Climate / Tier" />
                      <input class="gz-pol" data-i="${idx}" value="${(g.polity || '').replace(/"/g, '"')}" style="flex:1;" placeholder="Controlling Polity / Division" />
                    </div>
                    <button type="button" class="btn danger gz-del" data-i="${idx}">Remove</button>
                  </div>
                  <textarea class="gz-notes" data-i="${idx}" rows="2" style="width:100%;">${g.notes || ''}</textarea>
                </div>`
                  )
                  .join('')
              : '<p style="color:var(--muted);">No gazetteer locations added yet.</p>'
          }
        </div>
      `;

      body.querySelector('#gz-sync-map').onclick = () => {
        const existingNames = new Set(world.gazetteer.map((x) => x.name.toLowerCase()));
        for (const mk of world.mapData?.markers || []) {
          if (!existingNames.has(mk.name.toLowerCase())) {
            world.gazetteer.push({
              id: `gaz-${Date.now()}-${mk.id}`,
              name: mk.name,
              biome: `Settlement (${mk.kind})`,
              polity: '',
              notes: mk.notes || ''
            });
          }
        }
        StudioStore.saveNow();
        render(container);
      };
      body.querySelector('#gz-add').onclick = () => {
        world.gazetteer.unshift({ id: `gaz-${Date.now()}`, name: 'New Region', biome: 'Temperate Highland', polity: '', notes: '' });
        StudioStore.saveNow();
        render(container);
      };
      body.querySelectorAll('.gz-name').forEach((el) => (el.oninput = () => { world.gazetteer[Number(el.dataset.i)].name = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.gz-biome').forEach((el) => (el.oninput = () => { world.gazetteer[Number(el.dataset.i)].biome = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.gz-pol').forEach((el) => (el.oninput = () => { world.gazetteer[Number(el.dataset.i)].polity = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.gz-notes').forEach((el) => (el.oninput = () => { world.gazetteer[Number(el.dataset.i)].notes = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.gz-del').forEach((btn) => (btn.onclick = () => { world.gazetteer.splice(Number(btn.dataset.i), 1); StudioStore.saveNow(); render(container); }));
    } else if (activeTab === 'cultures') {
      body.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">Culture, Kinship, Religion & Social Institutions</h3>
            <button type="button" class="btn" id="cul-add">+ Add Cultural System</button>
          </div>
          ${
            world.cultures.length
              ? world.cultures
                  .map(
                    (c, idx) => `
                <div class="card" style="border-left:4px solid #7c3aed;padding:12px;">
                  <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                    <div class="row" style="flex:1;">
                      <input class="cul-name" data-i="${idx}" value="${(c.name || '').replace(/"/g, '"')}" style="font-weight:700;width:240px;" placeholder="Culture / Tradition Name" />
                      <input class="cul-dom" data-i="${idx}" value="${(c.domain || '').replace(/"/g, '"')}" style="flex:1;" placeholder="Domain (e.g., Religion, Kinship, Law, Material Culture)" />
                    </div>
                    <button type="button" class="btn danger cul-del" data-i="${idx}">Remove</button>
                  </div>
                  <textarea class="cul-notes" data-i="${idx}" rows="2" style="width:100%;">${c.notes || ''}</textarea>
                </div>`
                  )
                  .join('')
              : '<p style="color:var(--muted);">No cultural systems documented yet.</p>'
          }
        </div>
      `;

      body.querySelector('#cul-add').onclick = () => {
        world.cultures.unshift({ id: `cul-${Date.now()}`, name: 'New Cultural Tradition', domain: 'Kinship & Law', notes: '' });
        StudioStore.saveNow();
        render(container);
      };
      body.querySelectorAll('.cul-name').forEach((el) => (el.oninput = () => { world.cultures[Number(el.dataset.i)].name = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.cul-dom').forEach((el) => (el.oninput = () => { world.cultures[Number(el.dataset.i)].domain = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.cul-notes').forEach((el) => (el.oninput = () => { world.cultures[Number(el.dataset.i)].notes = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.cul-del').forEach((btn) => (btn.onclick = () => { world.cultures.splice(Number(btn.dataset.i), 1); StudioStore.saveNow(); render(container); }));
    } else if (activeTab === 'semiotics') {
      const semCatalog = KnowledgeCatalog.BUILTIN_ENTITIES.filter((e) => e.kind === 'Social Norm & Semiotics');
      const areas = ['All Domains', ...new Set(semCatalog.map((s) => s.area).filter(Boolean))];
      let areaFilter = 'All Domains';
      let searchFilter = '';

      body.innerHTML = `
        <div class="grid-2">
          <div class="card" style="max-height:74vh;overflow:auto;">
            <h3 style="margin-top:0;">🎭 Social Norms, Cultural Behaviors & Semiotics Catalog</h3>
            <div class="row" style="margin-bottom:10px;">
              <select id="wbs-area-sel">${areas.map((a) => `<option>${a}</option>`).join('')}</select>
              <input id="wbs-search" placeholder="Search reciprocity, hospitality, taboo, heraldry, Peircean signs..." style="flex:1;" />
            </div>
            <div id="wbs-catalog-list"></div>
          </div>

          <div class="card" style="max-height:74vh;overflow:auto;">
            <div class="row" style="justify-content:space-between;margin-bottom:8px;">
              <h3 style="margin:0;">${world.name} — Active Norms & Semiotic Systems (${world.socialSemiotics.length})</h3>
              <button type="button" class="btn secondary" id="wbs-add-custom" style="padding:4px 9px;font-size:11.5px;">+ Custom World Norm</button>
            </div>
            <div id="wbs-assigned-list"></div>
          </div>
        </div>
      `;

      function drawSemCatalog() {
        const filtered = semCatalog.filter((s) => {
          if (areaFilter !== 'All Domains' && s.area !== areaFilter) return false;
          if (searchFilter && !`${s.name} ${s.description} ${s.area}`.toLowerCase().includes(searchFilter)) return false;
          return true;
        });

        const host = body.querySelector('#wbs-catalog-list');
        host.innerHTML = filtered
          .map(
            (s) => `
          <div class="card" style="padding:10px;margin-bottom:8px;">
            <div class="row" style="justify-content:space-between;">
              <div><span class="pill">${s.area}</span> <strong>${s.name}</strong></div>
              <button type="button" class="btn wbs-import-btn" data-sid="${s.id}" style="padding:4px 9px;font-size:11.5px;">+ Apply to World</button>
            </div>
            <div style="font-size:12px;color:var(--muted);margin-top:4px;">${s.description}</div>
          </div>`
          )
          .join('');

        host.querySelectorAll('.wbs-import-btn').forEach((btn) => {
          btn.onclick = () => {
            const item = semCatalog.find((x) => x.id === btn.dataset.sid);
            if (!item) return;
            world.socialSemiotics.unshift({
              id: `wsem-${Date.now()}`,
              catalogId: item.id,
              name: item.name,
              area: item.area,
              polity: world.factions[0]?.name || 'All Polities',
              enforcement: 'Customary / Ritual Sanction',
              manifestation: item.description
            });
            StudioStore.saveNow();
            drawSemAssigned();
          };
        });
      }

      function drawSemAssigned() {
        const host = body.querySelector('#wbs-assigned-list');
        if (!world.socialSemiotics.length) {
          host.innerHTML = `<p style="color:var(--muted);">No social norms, cultural behaviors, or semiotic systems assigned yet. Select concepts from the left catalog or click <strong>+ Custom World Norm</strong>.</p>`;
          return;
        }

        host.innerHTML = world.socialSemiotics
          .map(
            (item, idx) => `
          <div class="card" style="padding:10px;margin-bottom:10px;border-left:4px solid #a855f7;">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <div>
                <span class="pill">${item.area || 'Social Norm'}</span>
                <input class="wbs-name" data-i="${idx}" value="${(item.name || '').replace(/"/g, '"')}" style="font-weight:700;width:260px;" />
              </div>
              <button type="button" class="btn danger wbs-del" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Remove</button>
            </div>

            <div class="grid-2" style="margin-bottom:6px;">
              <label style="font-size:12px;">Polity / Culture / Region
                <input class="wbs-pol" data-i="${idx}" value="${(item.polity || '').replace(/"/g, '"')}" style="width:100%;" />
              </label>
              <label style="font-size:12px;">Enforcement / Sanction Mechanism
                <input class="wbs-enf" data-i="${idx}" value="${(item.enforcement || '').replace(/"/g, '"')}" placeholder="Taboo, ostracism, sumptuary fine, oath..." style="width:100%;" />
              </label>
            </div>

            <label style="display:block;font-size:12px;">In-World Manifestation, Rituals & Semiotic Signs
              <textarea class="wbs-man" data-i="${idx}" rows="2" style="width:100%;margin-top:2px;">${item.manifestation || ''}</textarea>
            </label>
          </div>`
          )
          .join('');

        host.querySelectorAll('.wbs-name').forEach((el) => (el.oninput = () => { world.socialSemiotics[Number(el.dataset.i)].name = el.value; StudioStore.commit(); }));
        host.querySelectorAll('.wbs-pol').forEach((el) => (el.oninput = () => { world.socialSemiotics[Number(el.dataset.i)].polity = el.value; StudioStore.commit(); }));
        host.querySelectorAll('.wbs-enf').forEach((el) => (el.oninput = () => { world.socialSemiotics[Number(el.dataset.i)].enforcement = el.value; StudioStore.commit(); }));
        host.querySelectorAll('.wbs-man').forEach((el) => (el.oninput = () => { world.socialSemiotics[Number(el.dataset.i)].manifestation = el.value; StudioStore.commit(); }));
        host.querySelectorAll('.wbs-del').forEach((btn) => (btn.onclick = () => { world.socialSemiotics.splice(Number(btn.dataset.i), 1); StudioStore.saveNow(); drawSemAssigned(); }));
      }

      body.querySelector('#wbs-add-custom').onclick = () => {
        world.socialSemiotics.unshift({
          id: `wsem-${Date.now()}`,
          catalogId: '',
          name: `Custom Social Norm ${world.socialSemiotics.length + 1}`,
          area: 'Social Norms',
          polity: world.factions[0]?.name || '',
          enforcement: 'Customary Law',
          manifestation: ''
        });
        StudioStore.saveNow();
        drawSemAssigned();
      };

      body.querySelector('#wbs-area-sel').onchange = (e) => { areaFilter = e.target.value; drawSemCatalog(); };
      body.querySelector('#wbs-search').oninput = (e) => { searchFilter = e.target.value.toLowerCase(); drawSemCatalog(); };

      drawSemCatalog();
      drawSemAssigned();
    } else if (activeTab === 'documents') {
      StudioOffice.renderWordEditor?.(body, world, {
        workspaceLabel: world.name,
        workspaceKind: 'worldbuilding',
        allowLanguagePageApply: false,
        onBinderChanged: () => {
          syncWorldBinderUi(container, world);
          StudioStore.commit();
        }
      });
    } else if (activeTab === 'spreadsheets') {
      syncActiveSpreadsheetId(world);
      StudioOffice.renderExcelEditor?.(body, world, activeSpreadsheetId, {
        workspaceLabel: world.name,
        workspaceKind: 'worldbuilding',
        allowLanguagePageApply: false,
        onBinderChanged: () => {
          const sel = body.querySelector('#so-sh-sel');
          if (sel?.value) activeSpreadsheetId = sel.value;
          syncWorldBinderUi(container, world);
          StudioStore.commit();
        }
      });
      const sel = body.querySelector('#so-sh-sel');
      if (sel) {
        if (sel.value) activeSpreadsheetId = sel.value;
        sel.addEventListener('change', (e) => { activeSpreadsheetId = e.target.value; });
      }
    }
  }

  return { render };
})();