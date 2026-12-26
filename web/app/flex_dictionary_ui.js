// web/app/flex_dictionary_ui.js
// FieldWorks Language Explorer (FLEx) Interactive UI
// Provides:
//   1. WYSIWYG Dictionary Preview & Configurator (Root-based, Lexeme-based, Hybrid)
//   2. Reversal Index Explorer (L2 <- Analysis Language with live search & quick add)
//   3. Bulk Edit Workbench & Rapid Word Collection (Semantic Domains -> mOWL + Lexicon)
//   4. Example Sentence Finder (parallelCorpus, interlinearTexts, textCorpusLines -> Sense attach)
//   5. Interlinear Text & Word/Phone Alignment Inspector (with Concordance / KWIC & ASR hook)

window.FlexDictionaryUI = (() => {
  let activeSubTab = 'dictionary'; // 'dictionary' | 'reversals' | 'bulk-domains' | 'examples' | 'interlinear'
  let dictSearch = '';
  let revSearch = '';
  let revLang = 'en';
  let bulkPosFilter = '';
  let bulkTextFilter = '';
  let selectedDomainCode = '1';
  let exampleEntryId = '';
  let kwicQuery = '';
  let kwicGenre = '';
  let selectedTextId = '';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function persistAll(target, callbacks = {}) {
    window.StudioStore?.saveNow?.();
    callbacks.onChanged?.();
  }

  function renderDictionaryCard(entry, cfg, allEntries = []) {
    const fm = window.FlexDictionaryCore.ensureEntryFlexMeta(entry);
    const subentries = cfg.layoutMode !== 'lexeme'
      ? allEntries.filter((other) => other.id !== entry.id && other.flexMeta?.mainEntryRef === entry.id)
      : [];

    const variantsText = (entry.variants || [])
      .map((v) => (typeof v === 'string' ? v : v.form))
      .filter(Boolean)
      .join(', ');

    const stemsText = (fm.stemNames || [])
      .map((s) => `${s.name}: ${s.stemForm} [${(s.features || []).join(',')}]`)
      .join('; ');

    const sensesHtml = (fm.senses || []).map((s, i) => {
      const doms = (s.semanticDomains || []).map((d) => `${d.code} ${d.name}`).join('; ');
      const revs = (s.reversals || []).map((r) => `${r.form}${r.lang ? ` (${r.lang})` : ''}`).join(', ');
      const exHtml = cfg.showExamples && (s.examples || []).length
        ? `<div style="margin-top:3px;padding-left:10px;border-left:2px solid var(--td-border);font-size:12px;">
            ${s.examples.map((ex) => `<div><em>${escapeHtml(ex.vernacular)}</em>${ex.gloss ? ` <span class="mono" style="font-size:11px;color:var(--muted);">[${escapeHtml(ex.gloss)}]</span>` : ''}${ex.translation ? ` ‘${escapeHtml(ex.translation)}’` : ''}</div>`).join('')}
           </div>`
        : '';

      return `
        <div style="margin-top:4px;">
          <strong>${fm.senses.length > 1 ? `${i + 1}. ` : ''}</strong>
          <span style="font-style:italic;color:#0284c7;font-weight:700;">${escapeHtml(s.pos || entry.pos || '')}</span>
          <span> ${escapeHtml(s.gloss || entry.gloss || '')}</span>
          ${s.definition && s.definition !== s.gloss ? `<span style="color:var(--muted);"> — ${escapeHtml(s.definition)}</span>` : ''}
          ${cfg.showSemanticDomains && doms ? ` <span class="pill" style="font-size:10px;">SemDom: ${escapeHtml(doms)}</span>` : ''}
          ${cfg.showReversals && revs ? ` <span style="font-size:11px;color:var(--muted);">[Rev: ${escapeHtml(revs)}]</span>` : ''}
          ${exHtml}
        </div>
      `;
    }).join('');

    const subentriesHtml = subentries.length
      ? `<div style="margin-top:6px;padding-left:14px;border-left:2px dashed #7c3aed;">
          <div style="font-size:10.5px;font-weight:700;color:#7c3aed;text-transform:uppercase;">Subentries / Complex Forms</div>
          ${subentries.map((sub) => renderDictionaryCard(sub, { ...cfg, layoutMode: 'lexeme' }, [])).join('')}
         </div>`
      : '';

    return `
      <div style="padding:8px 10px;border-bottom:1px solid var(--td-border);line-height:1.5;">
        <div>
          <strong style="font-size:14.5px;">${escapeHtml(entry.form)}</strong>
          ${cfg.showIpa && entry.ipa ? ` <span class="mono" style="color:var(--muted);">[${escapeHtml(entry.ipa)}]</span>` : ''}
          ${cfg.showCvPattern && fm.cvPattern ? ` <span class="mono" style="font-size:11px;color:var(--muted);">(${escapeHtml(fm.cvPattern)})</span>` : ''}
          ${cfg.showMowlTags && entry.ontoClass ? ` <span class="pill" style="font-size:10px;">🧠 ${escapeHtml(entry.ontoClass)}</span>` : ''}
          ${cfg.showMowlTags && entry.ontoProperty ? ` <span class="pill" style="font-size:10px;">🔗 ${escapeHtml(entry.ontoProperty)}</span>` : ''}
        </div>
        ${cfg.showVariants && variantsText ? `<div style="font-size:12px;color:var(--muted);"><strong>Variants:</strong> ${escapeHtml(variantsText)}</div>` : ''}
        ${cfg.showStemNames && stemsText ? `<div style="font-size:12px;color:var(--muted);"><strong>Stem Names:</strong> <span class="mono">${escapeHtml(stemsText)}</span></div>` : ''}
        ${cfg.showSenses ? sensesHtml : ''}
        ${cfg.showEtymology && (fm.etymology?.protoForm || fm.etymology?.sourceLang) ? `<div style="font-size:11.5px;color:var(--muted);margin-top:3px;"><strong>Etym:</strong> ${escapeHtml(fm.etymology.sourceLang)} *${escapeHtml(fm.etymology.protoForm)} ${escapeHtml(fm.etymology.notes || '')}</div>` : ''}
        ${cfg.showMediaRefs && fm.mediaRefs?.length ? `<div style="font-size:11px;color:#10b981;margin-top:2px;">🎧 ${fm.mediaRefs.map((m) => escapeHtml(m.label || m.path)).join(', ')}</div>` : ''}
        ${cfg.showCustomFields && fm.customFields?.length ? `<div style="font-size:11px;color:var(--muted);margin-top:2px;">${fm.customFields.map((cf) => `<strong>${escapeHtml(cf.key)}:</strong> ${escapeHtml(cf.value)}`).join(' • ')}</div>` : ''}
        ${subentriesHtml}
      </div>
    `;
  }

  function render(container, target, callbacks = {}) {
    const flex = window.FlexDictionaryCore;
    if (!container || !target) return;
    if (!flex) {
      container.innerHTML = `<div class="card"><p style="color:var(--muted);">FlexDictionaryCore is not loaded.</p></div>`;
      return;
    }

    flex.ensureTargetState(target);
    const cfg = target.dictionaryConfig;
    const parser = callbacks.ensureParser
      ? callbacks.ensureParser(target)
      : window.ConlangFstCgParser?.getParserForConlang?.(target.id, { name: target.name });
    const scopeKey = window.MowlCorpusStore?.makeScopeKey?.(target.iso ? 'lang' : 'conlang', target.id || target.iso || 'default') || `scope:${target.id || 'default'}`;

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #0284c7;padding:10px 12px;margin-bottom:10px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div class="row" style="gap:5px;flex-wrap:wrap;">
            <button type="button" class="btn ${activeSubTab === 'dictionary' ? '' : 'ghost'}" data-ftab="dictionary">📖 WYSIWYG Dictionary (${target.lexicon.length})</button>
            <button type="button" class="btn ${activeSubTab === 'reversals' ? '' : 'ghost'}" data-ftab="reversals">🔄 Reversal Index</button>
            <button type="button" class="btn ${activeSubTab === 'bulk-domains' ? '' : 'ghost'}" data-ftab="bulk-domains">🗂️ Bulk Edit &amp; Semantic Domains</button>
            <button type="button" class="btn ${activeSubTab === 'examples' ? '' : 'ghost'}" data-ftab="examples">🔍 Example Finder</button>
            <button type="button" class="btn ${activeSubTab === 'interlinear' ? '' : 'ghost'}" data-ftab="interlinear">📜 Interlinear, Alignment &amp; KWIC (${target.interlinearTexts.length})</button>
          </div>
          <div class="row" style="gap:5px;flex-wrap:wrap;">
            <button type="button" class="btn secondary" id="flex-exp-lift" style="padding:3px 8px;font-size:11px;">⬇ Export LIFT</button>
            <button type="button" class="btn secondary" id="flex-exp-sfm" style="padding:3px 8px;font-size:11px;">⬇ Export SFM</button>
            <label class="btn ghost" style="padding:3px 8px;font-size:11px;cursor:pointer;">
              ⬆ Import LIFT / SFM
              <input type="file" id="flex-imp-file" accept=".lift,.xml,.sfm,.db,.txt" style="display:none;" />
            </label>
          </div>
        </div>
        <div id="flex-io-status" style="font-size:11.5px;color:#10b981;margin-top:4px;"></div>
      </div>
      <div id="flex-sub-host"></div>
    `;

    container.querySelectorAll('[data-ftab]').forEach((btn) => {
      btn.onclick = () => {
        activeSubTab = btn.dataset.ftab;
        render(container, target, callbacks);
      };
    });

    const downloadText = (filename, content, mime = 'text/plain;charset=utf-8') => {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    };

    container.querySelector('#flex-exp-lift').onclick = () => {
      const xml = flex.exportLiftXml(target);
      downloadText(`${(target.name || 'lexicon').replace(/\s+/g, '_')}.lift`, xml, 'application/xml;charset=utf-8');
      container.querySelector('#flex-io-status').textContent = `✅ Exported ${target.lexicon.length} entries to LIFT 0.13 XML.`;
    };

    container.querySelector('#flex-exp-sfm').onclick = () => {
      const sfm = flex.exportSfm(target);
      downloadText(`${(target.name || 'lexicon').replace(/\s+/g, '_')}.sfm`, sfm);
      container.querySelector('#flex-io-status').textContent = `✅ Exported ${target.lexicon.length} entries to SFM/Toolbox.`;
    };

    container.querySelector('#flex-imp-file').onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const count = /<lift\b|<entry\b/i.test(text)
        ? flex.importLiftXml(target, text)
        : flex.importSfm(target, text);
      if (parser && window.ConlangFstCgParser) {
        for (const entry of target.lexicon) {
          window.ConlangFstCgParser.addLexiconEntry(parser, entry);
        }
        callbacks.persistParser?.(target, parser);
      }
      persistAll(target, callbacks);
      render(container, target, callbacks);
      const statusEl = container.querySelector('#flex-io-status');
      if (statusEl) statusEl.textContent = `✅ Imported ${count} entries from ${file.name} and synced parser.`;
    };

    const host = container.querySelector('#flex-sub-host');

    // ==================== 1. WYSIWYG DICTIONARY VIEW & CONFIGURATOR ====================
    if (activeSubTab === 'dictionary') {
      const q = dictSearch.trim().toLowerCase();
      let entries = [...target.lexicon].sort((a, b) => String(a.form || '').localeCompare(String(b.form || '')));
      if (cfg.layoutMode === 'root') {
        entries = entries.filter((e) => !e.flexMeta?.mainEntryRef);
      }
      if (q) {
        entries = entries.filter((e) =>
          `${e.form} ${e.ipa || ''} ${e.gloss || ''} ${e.definition || ''} ${e.ontoClass || ''}`.toLowerCase().includes(q)
        );
      }

      const toggles = [
        ['showIpa', 'IPA'],
        ['showCvPattern', 'CV Pattern'],
        ['showVariants', 'Variants'],
        ['showStemNames', 'Stem Names'],
        ['showSenses', 'Senses'],
        ['showExamples', 'Examples'],
        ['showEtymology', 'Etymology'],
        ['showReversals', 'Reversals'],
        ['showSemanticDomains', 'Sem. Domains'],
        ['showMowlTags', 'mOWL Classes'],
        ['showMediaRefs', 'Media'],
        ['showCustomFields', 'Custom Fields']
      ];

      host.innerHTML = `
        <div class="grid-2" style="grid-template-columns:280px 1fr;align-items:start;gap:10px;">
          <div class="card" style="padding:10px;">
            <h4 style="margin-top:0;">⚙️ Dictionary Publication Config</h4>
            <label style="display:block;font-size:12px;margin-bottom:6px;">
              <strong>View Structure:</strong>
              <select id="flex-layout-mode" style="width:100%;margin-top:3px;">
                <option value="lexeme" ${cfg.layoutMode === 'lexeme' ? 'selected' : ''}>Lexeme-based (Flat Alphabetical)</option>
                <option value="root" ${cfg.layoutMode === 'root' ? 'selected' : ''}>Root-based (Nested Subentries)</option>
                <option value="hybrid" ${cfg.layoutMode === 'hybrid' ? 'selected' : ''}>Hybrid (Main + Cross-Referenced)</option>
              </select>
            </label>
            <div class="row" style="gap:5px;margin-bottom:8px;">
              <input id="flex-vws" value="${escapeHtml(cfg.vernacularWs)}" placeholder="Vernacular WS" style="width:50%;" title="Vernacular Writing System" />
              <input id="flex-aws" value="${escapeHtml(cfg.analysisLang)}" placeholder="Analysis WS" style="width:50%;" title="Analysis Writing System" />
            </div>
            <div style="font-size:11.5px;display:flex;flex-direction:column;gap:4px;">
              ${toggles.map(([key, lbl]) => `
                <label><input type="checkbox" class="flex-cfg-chk" data-key="${key}" ${cfg[key] ? 'checked' : ''} /> ${lbl}</label>
              `).join('')}
            </div>

            <hr style="border:none;border-top:1px solid var(--td-border);margin:10px 0;" />
            <h4 style="margin:0 0 6px;">🌱 Add Inflection Stem Name</h4>
            <select id="flex-sn-entry" style="width:100%;margin-bottom:5px;font-size:11.5px;">
              ${target.lexicon.map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.form)} (${escapeHtml(e.gloss || '')})</option>`).join('')}
            </select>
            <input id="flex-sn-name" placeholder="Stem Name (e.g. Irrealis Stem)" style="width:100%;margin-bottom:4px;" />
            <input id="flex-sn-form" placeholder="Allomorph Stem Form *" style="width:100%;margin-bottom:4px;" />
            <input id="flex-sn-feats" class="mono" placeholder="Features (e.g. IRR, SG)" style="width:100%;margin-bottom:5px;" />
            <button type="button" class="btn" id="flex-sn-add" style="width:100%;padding:4px 8px;font-size:11.5px;">+ Save Stem Name</button>
          </div>

          <div class="card" style="padding:10px 14px;">
            <div class="row" style="justify-content:space-between;margin-bottom:8px;gap:8px;">
              <h3 style="margin:0;">📖 WYSIWYG Dictionary Preview (${escapeHtml(cfg.layoutMode.toUpperCase())})</h3>
              <input id="flex-dict-q" value="${escapeHtml(dictSearch)}" placeholder="Search headwords, IPA, glosses..." style="width:240px;" />
            </div>
            <div style="background:var(--table-bg);border:1px solid var(--card-border);border-radius:6px;max-height:540px;overflow:auto;">
              ${entries.map((e) => renderDictionaryCard(e, cfg, target.lexicon)).join('') || '<p style="padding:14px;color:var(--muted);text-align:center;">No entries match the current filter.</p>'}
            </div>
          </div>
        </div>
      `;

      host.querySelector('#flex-layout-mode').onchange = (e) => {
        cfg.layoutMode = e.target.value;
        persistAll(target, callbacks);
        render(container, target, callbacks);
      };
      host.querySelector('#flex-vws').onchange = (e) => { cfg.vernacularWs = e.target.value.trim() || 'vern'; persistAll(target, callbacks); };
      host.querySelector('#flex-aws').onchange = (e) => { cfg.analysisLang = e.target.value.trim() || 'en'; persistAll(target, callbacks); };
      host.querySelectorAll('.flex-cfg-chk').forEach((chk) => {
        chk.onchange = () => {
          cfg[chk.dataset.key] = chk.checked;
          persistAll(target, callbacks);
          render(container, target, callbacks);
        };
      });
      host.querySelector('#flex-dict-q').oninput = (e) => {
        dictSearch = e.target.value;
        render(container, target, callbacks);
      };
      host.querySelector('#flex-sn-add').onclick = () => {
        const entryId = host.querySelector('#flex-sn-entry')?.value;
        const name = host.querySelector('#flex-sn-name').value.trim();
        const stemForm = host.querySelector('#flex-sn-form').value.trim();
        const features = host.querySelector('#flex-sn-feats').value.trim();
        if (!entryId || !name || !stemForm) return;
        flex.addStemName(target, entryId, { name, stemForm, features });
        persistAll(target, callbacks);
        render(container, target, callbacks);
      };
      return;
    }

    // ==================== 2. REVERSAL INDEX (L2 <- ANALYSIS LANGUAGE) ====================
    if (activeSubTab === 'reversals') {
      const reversals = flex.buildReversalIndex(target, revLang);
      const q = revSearch.trim().toLowerCase();
      const filteredRevs = q
        ? reversals.filter((r) => r.headword.toLowerCase().includes(q) || r.refs.some((x) => x.vernacularForm.toLowerCase().includes(q)))
        : reversals;

      host.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
            <h3 style="margin:0;">🔄 Reversal Index (${escapeHtml(revLang.toUpperCase())} → ${escapeHtml(target.name || 'Vernacular')})</h3>
            <div class="row" style="gap:6px;">
              <input id="flex-rev-lang" value="${escapeHtml(revLang)}" placeholder="Lang (en, es, fr)" style="width:95px;" />
              <input id="flex-rev-q" value="${escapeHtml(revSearch)}" placeholder="Filter reversal headwords..." style="width:210px;" />
            </div>
          </div>

          <div class="row" style="gap:6px;margin-bottom:10px;padding:8px;background:var(--table-bg);border-radius:6px;">
            <select id="flex-rev-entry" style="min-width:170px;">
              ${target.lexicon.map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.form)} (${escapeHtml(e.gloss || '')})</option>`).join('')}
            </select>
            <input id="flex-rev-new" placeholder="New Reversal Headword (e.g. walk, caminar) *" style="flex:1;" />
            <button type="button" class="btn" id="flex-rev-add">+ Add Reversal</button>
          </div>

          <table>
            <thead>
              <tr>
                <th>Reversal Headword</th>
                <th>Linked Vernacular Entries &amp; Senses</th>
                <th>POS &amp; mOWL</th>
              </tr>
            </thead>
            <tbody>
              ${filteredRevs.map((rev) => `
                <tr>
                  <td><strong>${escapeHtml(rev.headword)}</strong> <span class="pill" style="font-size:10px;">${escapeHtml(rev.lang)}</span></td>
                  <td>
                    ${rev.refs.map((ref) => `
                      <div style="margin-bottom:2px;">
                        <strong>${escapeHtml(ref.vernacularForm)}</strong>
                        ${ref.ipa ? `<span class="mono" style="font-size:11px;color:var(--muted);"> [${escapeHtml(ref.ipa)}]</span>` : ''}
                        <span style="font-size:12px;color:var(--muted);"> (Sense #${ref.senseNumber}: ${escapeHtml(ref.gloss)})</span>
                      </div>
                    `).join('')}
                  </td>
                  <td class="mono" style="font-size:11px;">
                    ${rev.refs.map((ref) => `${escapeHtml(ref.pos)}${ref.ontoClass ? ` • 🧠 ${escapeHtml(ref.ontoClass)}` : ''}`).join('<br/>')}
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--muted);">No reversal entries found.</td></tr>'}
            </tbody>
          </table>
        </div>
      `;

      host.querySelector('#flex-rev-lang').onchange = (e) => { revLang = e.target.value.trim() || 'en'; render(container, target, callbacks); };
      host.querySelector('#flex-rev-q').oninput = (e) => { revSearch = e.target.value; render(container, target, callbacks); };
      host.querySelector('#flex-rev-add').onclick = () => {
        const entryId = host.querySelector('#flex-rev-entry')?.value;
        const hw = host.querySelector('#flex-rev-new').value.trim();
        const entry = target.lexicon.find((e) => e.id === entryId);
        if (!entry || !hw) return;
        const fm = flex.ensureEntryFlexMeta(entry);
        fm.senses[0].reversals.push({ lang: revLang, form: hw });
        persistAll(target, callbacks);
        render(container, target, callbacks);
      };
      return;
    }

    // ==================== 3. BULK EDIT & RAPID WORD COLLECTION (SEMANTIC DOMAINS) ====================
    if (activeSubTab === 'bulk-domains') {
      const matchingEntries = target.lexicon.filter((e) => {
        if (bulkPosFilter && String(e.pos || '').toUpperCase() !== bulkPosFilter.toUpperCase()) return false;
        if (bulkTextFilter && !`${e.form} ${e.gloss} ${e.definition || ''}`.toLowerCase().includes(bulkTextFilter.toLowerCase())) return false;
        return true;
      });
      const activeDom = flex.SEMANTIC_DOMAINS.find((d) => d.code === selectedDomainCode) || flex.SEMANTIC_DOMAINS[0];

      host.innerHTML = `
        <div class="grid-2" style="align-items:start;gap:10px;">
          <div class="card" style="border-left:4px solid #f59e0b;">
            <h3 style="margin-top:0;">🛠️ Lexicon Bulk Edit (${matchingEntries.length} matched)</h3>
            <div class="row" style="gap:6px;margin-bottom:8px;">
              <input id="bulk-f-pos" value="${escapeHtml(bulkPosFilter)}" placeholder="Filter POS (e.g. N, V)" style="width:130px;" />
              <input id="bulk-f-txt" value="${escapeHtml(bulkTextFilter)}" placeholder="Filter text/gloss..." style="flex:1;" />
            </div>
            <div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap;">
              <input id="bulk-set-pos" placeholder="Set POS (optional)" style="width:135px;" />
              <input id="bulk-set-owl" placeholder="Set OWL Class (e.g. bfo:Process)" style="flex:1;" />
            </div>
            <div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap;">
              <select id="bulk-set-dom" style="flex:1;">
                <option value="">Assign Semantic Domain (optional)...</option>
                ${flex.SEMANTIC_DOMAINS.map((d) => `<option value="${d.code}">${d.code} — ${escapeHtml(d.name)} (${escapeHtml(d.owlClass)})</option>`).join('')}
              </select>
            </div>
            <div class="row" style="gap:6px;margin-bottom:8px;">
              <input id="bulk-cf-key" placeholder="Custom Field Key" style="width:45%;" />
              <input id="bulk-cf-val" placeholder="Custom Field Value" style="width:55%;" />
            </div>
            <button type="button" class="btn" id="bulk-apply-btn">⚡ Apply Bulk Patch to ${matchingEntries.length} Entries</button>
            <div id="bulk-status" style="font-size:11.5px;color:#10b981;margin-top:6px;"></div>
          </div>

          <div class="card" style="border-left:4px solid #7c3aed;">
            <h3 style="margin-top:0;">🌐 Rapid Word Collection (Semantic Domains + mOWL)</h3>
            <select id="rwc-dom-sel" style="width:100%;margin-bottom:8px;">
              ${flex.SEMANTIC_DOMAINS.map((d) => `<option value="${d.code}" ${d.code === activeDom.code ? 'selected' : ''}>${d.code}. ${escapeHtml(d.name)} → [${escapeHtml(d.owlClass)}]</option>`).join('')}
            </select>
            <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px;">
              <strong>Elicitation Prompts:</strong> ${activeDom.prompts.map((p) => `<span class="pill" style="font-size:10.5px;">${escapeHtml(p)}</span>`).join(' ')}
            </div>
            <div class="row" style="gap:5px;margin-bottom:6px;">
              <input id="rwc-form" placeholder="Vernacular Form *" style="flex:1;" />
              <input id="rwc-ipa" placeholder="/IPA/" style="width:90px;" />
              <input id="rwc-pos" value="N" style="width:65px;" />
              <input id="rwc-gloss" placeholder="Gloss *" style="flex:1;" />
            </div>
            <button type="button" class="btn" id="rwc-add-btn">+ Collect Word into Lexicon &amp; mOWL</button>
          </div>
        </div>
      `;

      host.querySelector('#bulk-f-pos').oninput = (e) => { bulkPosFilter = e.target.value; render(container, target, callbacks); };
      host.querySelector('#bulk-f-txt').oninput = (e) => { bulkTextFilter = e.target.value; render(container, target, callbacks); };
      host.querySelector('#bulk-apply-btn').onclick = () => {
        const domCode = host.querySelector('#bulk-set-dom').value;
        const domObj = flex.SEMANTIC_DOMAINS.find((d) => d.code === domCode) || null;
        const patch = {};
        const newPos = host.querySelector('#bulk-set-pos').value.trim();
        const newOwl = host.querySelector('#bulk-set-owl').value.trim();
        const cfKey = host.querySelector('#bulk-cf-key').value.trim();
        const cfVal = host.querySelector('#bulk-cf-val').value.trim();
        if (newPos) patch.pos = newPos;
        if (newOwl) patch.ontoClass = newOwl;
        if (domObj) patch.semanticDomain = { code: domObj.code, name: domObj.name, owlClass: domObj.owlClass };
        if (cfKey) patch.customField = { key: cfKey, value: cfVal, scope: 'entry' };

        const count = flex.bulkEditLexicon(target, (e) => matchingEntries.includes(e), patch);
        persistAll(target, callbacks);
        render(container, target, callbacks);
        const st = container.querySelector('#bulk-status');
        if (st) st.textContent = `✅ Updated ${count} entries.`;
      };

      host.querySelector('#rwc-dom-sel').onchange = (e) => { selectedDomainCode = e.target.value; render(container, target, callbacks); };
      host.querySelector('#rwc-add-btn').onclick = () => {
        const form = host.querySelector('#rwc-form').value.trim();
        const gloss = host.querySelector('#rwc-gloss').value.trim();
        if (!form || !gloss) return;
        const entry = {
          id: `lx-${Date.now()}`,
          form,
          lemma: form.replace(/^-+|-+$|^=+|=+$/g, ''),
          ipa: host.querySelector('#rwc-ipa').value.trim(),
          variants: [],
          elementType: 'pos',
          pos: host.querySelector('#rwc-pos').value.trim().toUpperCase() || 'N',
          gloss,
          definition: gloss,
          ontoClass: activeDom.owlClass
        };
        flex.ensureEntryFlexMeta(entry);
        entry.flexMeta.senses[0].semanticDomains = [{ code: activeDom.code, name: activeDom.name, owlClass: activeDom.owlClass }];
        target.lexicon.unshift(entry);
        window.ConlangLexiconUI?.syncLexemeToMowl?.(target, entry);
        if (parser && window.ConlangFstCgParser) {
          window.ConlangFstCgParser.addLexiconEntry(parser, entry);
          callbacks.persistParser?.(target, parser);
        }
        persistAll(target, callbacks);
        render(container, target, callbacks);
      };
      return;
    }

    // ==================== 4. EXAMPLE SENTENCE FINDER ====================
    if (activeSubTab === 'examples') {
      if (!exampleEntryId && target.lexicon.length) exampleEntryId = target.lexicon[0].id;
      const entry = target.lexicon.find((e) => e.id === exampleEntryId) || null;
      const candidates = entry ? flex.findCorpusExamplesForEntry(target, entry, 12) : [];

      host.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;gap:8px;">
            <h3 style="margin:0;">🔍 Corpus Example Sentence Finder</h3>
            <select id="ex-entry-sel" style="min-width:240px;">
              ${target.lexicon.map((e) => `<option value="${escapeHtml(e.id)}" ${e.id === exampleEntryId ? 'selected' : ''}>${escapeHtml(e.form)} — ${escapeHtml(e.gloss || '')}</option>`).join('')}
            </select>
          </div>
          ${
            entry
              ? `<div>
                  <p style="font-size:12px;color:var(--muted);">Found <strong>${candidates.length}</strong> corpus attestation(s) for <strong>${escapeHtml(entry.form)}</strong>:</p>
                  ${candidates.map((cand, i) => `
                    <div class="row" style="justify-content:space-between;padding:6px 8px;border-bottom:1px solid var(--td-border);gap:8px;">
                      <div>
                        <div><strong>${escapeHtml(cand.vernacular)}</strong></div>
                        ${cand.gloss ? `<div class="mono" style="font-size:11px;color:var(--muted);">${escapeHtml(cand.gloss)}</div>` : ''}
                        ${cand.translation ? `<div style="font-size:12px;">‘${escapeHtml(cand.translation)}’</div>` : ''}
                      </div>
                      <button type="button" class="btn ex-attach-btn" data-idx="${i}" style="padding:3px 9px;font-size:11px;">+ Attach to Sense 1</button>
                    </div>
                  `).join('') || '<p style="color:var(--muted);font-size:12px;">No matching corpus sentences found yet. Add sentences in Interlinear Texts or Corpus first.</p>'}
                </div>`
              : '<p style="color:var(--muted);">Add lexemes first to search for example sentences.</p>'
          }
        </div>
      `;

      const sel = host.querySelector('#ex-entry-sel');
      if (sel) sel.onchange = () => { exampleEntryId = sel.value; render(container, target, callbacks); };
      host.querySelectorAll('.ex-attach-btn').forEach((btn) => {
        btn.onclick = () => {
          const cand = candidates[Number(btn.dataset.idx)];
          if (!entry || !cand) return;
          const fm = flex.ensureEntryFlexMeta(entry);
          fm.senses[0].examples.push(cand);
          persistAll(target, callbacks);
          render(container, target, callbacks);
        };
      });
      return;
    }

    // ==================== 5. INTERLINEAR TEXTS, WORD/PHONE ALIGNMENT & CONCORDANCE (KWIC) ====================
    if (activeSubTab === 'interlinear') {
      if (!selectedTextId && target.interlinearTexts.length) selectedTextId = target.interlinearTexts[0].id;
      const activeDoc = target.interlinearTexts.find((t) => t.id === selectedTextId) || null;
      const kwicHits = kwicQuery ? flex.buildConcordance(target, kwicQuery, { genre: kwicGenre }) : [];

      host.innerHTML = `
        <div class="grid-2" style="align-items:start;gap:10px;">
          <div class="card" style="border-left:4px solid #10b981;">
            <h3 style="margin-top:0;">📜 Interlinear Text &amp; Word/Phone Alignment</h3>
            <div class="row" style="gap:5px;margin-bottom:6px;">
              <input id="itx-title" placeholder="Text Title *" style="flex:1;" />
              <input id="itx-genre" value="narrative" placeholder="Genre" style="width:110px;" />
            </div>
            <textarea id="itx-body" rows="3" style="width:100%;margin-bottom:6px;" placeholder="Enter baseline vernacular lines (one sentence per line)..."></textarea>
            <div class="row" style="justify-content:space-between;margin-bottom:10px;">
              <button type="button" class="btn" id="itx-create-btn">+ Interlinearize &amp; Parse</button>
              <select id="itx-doc-sel" style="max-width:210px;">
                ${target.interlinearTexts.map((d) => `<option value="${escapeHtml(d.id)}" ${d.id === selectedTextId ? 'selected' : ''}>${escapeHtml(d.title)} (${d.segments.length})</option>`).join('') || '<option value="">No interlinear texts</option>'}
              </select>
            </div>

            ${
              activeDoc
                ? `<div>
                    <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                      <strong>${escapeHtml(activeDoc.title)} [${escapeHtml(activeDoc.genre)}]</strong>
                      <button type="button" class="btn secondary" id="itx-approve-all" style="padding:2px 8px;font-size:11px;">✓ Approve All Remaining</button>
                    </div>
                    <div style="max-height:360px;overflow:auto;">
                      ${activeDoc.segments.map((seg, sIdx) => `
                        <div style="padding:7px 9px;border:1px solid var(--card-border);border-radius:5px;margin-bottom:6px;background:var(--table-bg);">
                          <div class="row" style="justify-content:space-between;">
                            <strong>#${seg.index} ${escapeHtml(seg.vernacular)}</strong>
                            <span class="pill" style="font-size:10px;">${seg.approved ? '✓ Approved' : seg.ambiguities?.length ? `⚠ ${seg.ambiguities.length} Ambig.` : 'Draft'}</span>
                          </div>
                          <div class="mono" style="font-size:11.5px;margin-top:3px;">${escapeHtml(seg.morphemeLine)}</div>
                          <div class="mono" style="font-size:11.5px;color:#0284c7;">${escapeHtml(seg.glossLine)}</div>
                          <div style="font-size:12px;color:#10b981;">‘${escapeHtml(seg.freeTranslation)}’</div>
                          ${
                            (seg.alignments || []).length
                              ? `<div class="mono" style="font-size:10.5px;color:var(--muted);margin-top:3px;">Alignments: ${seg.alignments.map((a) => `${escapeHtml(a.unit)}[${a.xmin}–${a.xmax}s]`).join(' ')}</div>`
                              : ''
                          }
                          <div class="row" style="gap:5px;margin-top:4px;">
                            <button type="button" class="btn ghost itx-copy-gloss" data-si="${sIdx}" style="padding:1px 6px;font-size:10.5px;">Copy Gloss → Free</button>
                            <button type="button" class="btn ghost itx-toggle-app" data-si="${sIdx}" style="padding:1px 6px;font-size:10.5px;">${seg.approved ? 'Unapprove' : 'Approve'}</button>
                          </div>
                        </div>
                      `).join('')}
                    </div>
                  </div>`
                : '<p style="color:var(--muted);font-size:12px;">Create an interlinear text above to inspect morphemes, glosses, ambiguities, and word/phone alignment intervals.</p>'
            }
          </div>

          <div class="card" style="border-left:4px solid #0ea5e9;">
            <h3 style="margin-top:0;">🔎 Corpus Concordance (KWIC)</h3>
            <div class="row" style="gap:6px;margin-bottom:8px;">
              <input id="kwic-q" value="${escapeHtml(kwicQuery)}" placeholder="Search word or morpheme..." style="flex:1;" />
              <input id="kwic-genre" value="${escapeHtml(kwicGenre)}" placeholder="Genre filter" style="width:115px;" />
            </div>
            <div style="max-height:440px;overflow:auto;">
              <table>
                <thead>
                  <tr>
                    <th style="text-align:right;">Left Context</th>
                    <th style="text-align:center;">Keyword</th>
                    <th>Right Context</th>
                    <th>Source / Gloss</th>
                  </tr>
                </thead>
                <tbody>
                  ${kwicHits.map((h) => `
                    <tr>
                      <td style="text-align:right;color:var(--muted);font-size:11.5px;">${escapeHtml(h.leftContext)}</td>
                      <td style="text-align:center;font-weight:700;color:#0284c7;">${escapeHtml(h.keyword)}</td>
                      <td style="color:var(--muted);font-size:11.5px;">${escapeHtml(h.rightContext)}</td>
                      <td style="font-size:11px;"><strong>${escapeHtml(h.title)}</strong>${h.gloss ? `<div class="mono">${escapeHtml(h.gloss)}</div>` : ''}</td>
                    </tr>
                  `).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--muted);">Enter a query above to view KWIC concordance hits across texts and corpora.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;

      host.querySelector('#itx-create-btn').onclick = () => {
        const title = host.querySelector('#itx-title').value.trim() || `Text #${target.interlinearTexts.length + 1}`;
        const genre = host.querySelector('#itx-genre').value.trim() || 'narrative';
        const rawText = host.querySelector('#itx-body').value.trim();
        if (!rawText) return;
        const doc = flex.createInterlinearText(target, { title, genre, rawText, parser });
        selectedTextId = doc.id;
        persistAll(target, callbacks);
        render(container, target, callbacks);
      };

      const docSel = host.querySelector('#itx-doc-sel');
      if (docSel) docSel.onchange = () => { selectedTextId = docSel.value; render(container, target, callbacks); };

      const appAll = host.querySelector('#itx-approve-all');
      if (appAll && activeDoc) {
        appAll.onclick = () => {
          activeDoc.segments.forEach((s) => { s.approved = true; });
          persistAll(target, callbacks);
          render(container, target, callbacks);
        };
      }

      host.querySelectorAll('.itx-copy-gloss').forEach((btn) => {
        btn.onclick = () => {
          if (!activeDoc) return;
          const seg = activeDoc.segments[Number(btn.dataset.si)];
          if (seg) seg.freeTranslation = seg.glossLine;
          persistAll(target, callbacks);
          render(container, target, callbacks);
        };
      });

      host.querySelectorAll('.itx-toggle-app').forEach((btn) => {
        btn.onclick = () => {
          if (!activeDoc) return;
          const seg = activeDoc.segments[Number(btn.dataset.si)];
          if (seg) seg.approved = !seg.approved;
          persistAll(target, callbacks);
          render(container, target, callbacks);
        };
      });

      host.querySelector('#kwic-q').oninput = (e) => { kwicQuery = e.target.value; render(container, target, callbacks); };
      host.querySelector('#kwic-genre').oninput = (e) => { kwicGenre = e.target.value; render(container, target, callbacks); };
    }
  }

  return { render };
})();
