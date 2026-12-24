// web/app/conlang_evolution_studio.js
// Conditioned Allolex/Variant Environment Rules + Diachronic Evolution Timeline
// (phonotactics, grammar, constructions, semantics) + Batch Lexicon Evolution Engine.

window.ConlangEvolutionStudio = (() => {
  const PRESET_EVOLUTION_RULES = [
    {
      id: 'preset-lenition-intervocalic',
      label: 'Intervocalic Stop Lenition (p,t,k → b,d,g)',
      domain: 'phonotactics',
      pattern: '([ptk])(?=[aeiouà-öø-ÿ])',
      flags: 'giu',
      replacement: (m) => ({ p: 'b', t: 'd', k: 'g', P: 'B', T: 'D', K: 'G' }[m] || m),
      isRegex: true,
      posFilter: '',
      semanticShift: '',
      note: 'Voicing of voiceless stops between vowels.'
    },
    {
      id: 'preset-palatalization',
      label: 'Front-Vowel Palatalization (ti,ki → chi,ch)',
      domain: 'phonotactics',
      pattern: '([tk])(?=[ieíé])',
      flags: 'giu',
      replacement: (m) => (m.toLowerCase() === 't' ? 'ch' : 'ch'),
      isRegex: true,
      posFilter: '',
      semanticShift: '',
      note: 'Affrication before high/mid front vowels.'
    },
    {
      id: 'preset-vowel-length-merger',
      label: 'Long-to-Short Vowel Merger (aa,ee,ii,oo,uu → a,e,i,o,u)',
      domain: 'phonotactics',
      pattern: '([aeiou])\\1',
      flags: 'giu',
      replacement: '$1',
      isRegex: true,
      posFilter: '',
      semanticShift: '',
      note: 'Loss of phonemic vowel length contrast.'
    },
    {
      id: 'preset-noun-grammaticalization',
      label: 'Nominal → Classifier / Marker Grammaticalization',
      domain: 'grammar',
      pattern: '',
      flags: '',
      replacement: '',
      isRegex: false,
      posFilter: 'N',
      semanticShift: 'grammaticalized into functional classifier/marker',
      note: 'Tags nouns as grammaticalized in constructional frames.'
    },
    {
      id: 'preset-pejoration',
      label: 'Semantic Pejoration / Narrowing Note',
      domain: 'semantics',
      pattern: '',
      flags: '',
      replacement: '',
      isRegex: false,
      posFilter: '',
      semanticShift: 'narrowed / pejorated in modern register',
      note: 'Appends diachronic semantic shift note without altering surface form.'
    }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function ensureEvolutionState(cl) {
    if (!cl.evolution || typeof cl.evolution !== 'object') {
      cl.evolution = {
        currentStage: 'Stage 0 (Proto)',
        timeline: [],
        changes: {
          phonotactics: [],
          grammar: [],
          constructions: [],
          semantics: []
        },
        snapshots: []
      };
    }
    const ev = cl.evolution;
    if (!ev.currentStage) ev.currentStage = 'Stage 0 (Proto)';
    if (!Array.isArray(ev.timeline)) ev.timeline = [];
    if (!ev.changes || typeof ev.changes !== 'object') ev.changes = {};
    for (const d of ['phonotactics', 'grammar', 'constructions', 'semantics']) {
      if (!Array.isArray(ev.changes[d])) ev.changes[d] = [];
    }
    if (!Array.isArray(ev.snapshots)) ev.snapshots = [];
    return ev;
  }

  function normalizeVariantEntry(v) {
    if (typeof v === 'string') {
      return {
        form: v.trim(),
        morphEnv: '',
        phonEnv: '',
        synEnv: '',
        attachment: '',
        posOverride: '',
        notes: ''
      };
    }
    return {
      form: String(v?.form || '').trim(),
      morphEnv: String(v?.morphEnv || '').trim(),
      phonEnv: String(v?.phonEnv || '').trim(),
      synEnv: String(v?.synEnv || '').trim(),
      attachment: String(v?.attachment || '').trim(),
      posOverride: String(v?.posOverride || '').trim(),
      notes: String(v?.notes || '').trim()
    };
  }

  function getVariantForms(lexEntry) {
    return (Array.isArray(lexEntry?.variants) ? lexEntry.variants : [])
      .map((v) => normalizeVariantEntry(v).form)
      .filter(Boolean);
  }

  function formatVariantEnvSummary(v) {
    const nv = normalizeVariantEntry(v);
    const parts = [];
    if (nv.morphEnv) parts.push(`morph:${nv.morphEnv}`);
    if (nv.phonEnv) parts.push(`phon:${nv.phonEnv}`);
    if (nv.synEnv) parts.push(`syn:${nv.synEnv}`);
    if (nv.attachment) parts.push(`att:${nv.attachment}`);
    if (nv.posOverride) parts.push(`POS:${nv.posOverride}`);
    return parts.join(' • ');
  }

  function addVariantRule(lexEntry, ruleInput) {
    if (!lexEntry) return null;
    if (!Array.isArray(lexEntry.variants)) lexEntry.variants = [];
    const norm = normalizeVariantEntry(ruleInput);
    if (!norm.form) return null;
    const idx = lexEntry.variants.findIndex(
      (x) => normalizeVariantEntry(x).form.toLowerCase() === norm.form.toLowerCase()
    );
    if (idx >= 0) {
      lexEntry.variants[idx] = { ...normalizeVariantEntry(lexEntry.variants[idx]), ...norm };
    } else {
      lexEntry.variants.push(norm);
    }
    return norm;
  }

  /**
   * Evaluates conditioned allolex variants against optional morphological/phonological/syntactic context.
   * context: { morphTag?, leftPhon?, rightPhon?, synSlot?, prevPos?, nextPos? }
   */
  function resolveVariantForContext(lexEntry, context = {}) {
    const variants = (Array.isArray(lexEntry?.variants) ? lexEntry.variants : []).map(normalizeVariantEntry);
    const mTag = String(context.morphTag || '').toLowerCase();
    const lPhon = String(context.leftPhon || '');
    const rPhon = String(context.rightPhon || '');
    const sSlot = String(context.synSlot || '').toUpperCase();

    for (const v of variants) {
      if (!v.form) continue;
      let matched = false;
      const reasons = [];

      if (v.morphEnv && mTag && new RegExp(v.morphEnv, 'i').test(mTag)) {
        matched = true;
        reasons.push(`morph:${v.morphEnv}`);
      }
      if (v.phonEnv) {
        const envTest = `${lPhon}_${rPhon}`;
        try {
          if (new RegExp(v.phonEnv, 'u').test(envTest) || (rPhon && new RegExp(v.phonEnv, 'u').test(rPhon))) {
            matched = true;
            reasons.push(`phon:${v.phonEnv}`);
          }
        } catch {
          if (envTest.includes(v.phonEnv)) {
            matched = true;
            reasons.push(`phon:${v.phonEnv}`);
          }
        }
      }
      if (v.synEnv && sSlot && sSlot.includes(v.synEnv.toUpperCase())) {
        matched = true;
        reasons.push(`syn:${v.synEnv}`);
      }

      if (matched) {
        return {
          form: v.form,
          matched: true,
          rule: v,
          reason: reasons.join(', ')
        };
      }
    }

    return { form: lexEntry.form, matched: false, rule: null, reason: 'default-form' };
  }

  function applyRuleToString(input, rule) {
    const text = String(input || '');
    if (!text || !rule.pattern) return text;
    if (rule.isRegex) {
      try {
        const re = new RegExp(rule.pattern, rule.flags || 'gu');
        if (typeof rule.replacement === 'function') return text.replace(re, rule.replacement);
        return text.replace(re, rule.replacement ?? '');
      } catch {
        return text;
      }
    }
    return text.split(rule.pattern).join(rule.replacement ?? '');
  }

  function previewLexiconEvolution(cl, rule) {
    const lex = Array.isArray(cl?.lexicon) ? cl.lexicon : [];
    const changes = [];
    for (const entry of lex) {
      if (rule.posFilter && String(entry.pos || '').toUpperCase() !== String(rule.posFilter).toUpperCase()) {
        continue;
      }
      const oldForm = entry.form || '';
      const newForm = rule.pattern ? applyRuleToString(oldForm, rule) : oldForm;
      const oldGloss = entry.gloss || '';
      const newGloss = rule.glossReplacement
        ? applyRuleToString(oldGloss, { ...rule, pattern: rule.glossPattern || rule.pattern })
        : oldGloss;
      const formChanged = Boolean(rule.pattern && newForm !== oldForm);
      const glossChanged = Boolean(rule.glossReplacement && newGloss !== oldGloss);
      const semChanged = Boolean(rule.semanticShift);

      if (formChanged || glossChanged || semChanged) {
        changes.push({
          id: entry.id,
          oldForm,
          newForm,
          oldGloss,
          newGloss,
          semanticShift: rule.semanticShift || '',
          formChanged,
          glossChanged
        });
      }
    }
    return changes;
  }

  function applyLexiconEvolution(cl, rule, options = {}) {
    ensureEvolutionState(cl);
    const preview = previewLexiconEvolution(cl, rule);
    const preserveOldAsVariant = options.preserveOldAsVariant !== false;
    const stageName = String(options.stageName || '').trim() || `Stage ${cl.evolution.timeline.length + 1}`;
    const domain = ['phonotactics', 'grammar', 'constructions', 'semantics'].includes(rule.domain)
      ? rule.domain
      : 'phonotactics';

    // Save pre-evolution snapshot for rollback
    cl.evolution.snapshots.unshift({
      id: `snap-${Date.now()}`,
      stageName,
      createdAt: new Date().toISOString(),
      lexicon: JSON.parse(JSON.stringify(cl.lexicon || [])),
      phonologySummary: cl.phonologySummary || '',
      morphosyntaxSummary: cl.morphosyntaxSummary || ''
    });
    if (cl.evolution.snapshots.length > 20) cl.evolution.snapshots.length = 20;

    const byId = new Map((cl.lexicon || []).map((x) => [x.id, x]));
    for (const ch of preview) {
      const entry = byId.get(ch.id);
      if (!entry) continue;
      if (ch.formChanged) {
        if (preserveOldAsVariant && ch.oldForm) {
          addVariantRule(entry, {
            form: ch.oldForm,
            morphEnv: `archaic:${cl.evolution.currentStage}`,
            notes: `Pre-${stageName} form`
          });
        }
        entry.form = ch.newForm;
        entry.lemma = ch.newForm.replace(/^-+|-+$|^=+|=+$/g, '');
      }
      if (ch.glossChanged) entry.gloss = ch.newGloss;
      if (ch.semanticShift) {
        entry.definition = [entry.definition, `[${stageName}] ${ch.semanticShift}`].filter(Boolean).join(' — ');
      }
    }

    const record = {
      id: `ev-${Date.now()}`,
      stageName,
      domain,
      summary: rule.label || `${rule.pattern} → ${rule.replacement || ''}`,
      rule: {
        pattern: rule.pattern || '',
        replacement: typeof rule.replacement === 'string' ? rule.replacement : '[fn]',
        isRegex: Boolean(rule.isRegex),
        posFilter: rule.posFilter || '',
        semanticShift: rule.semanticShift || ''
      },
      affectedCount: preview.length,
      timestamp: new Date().toISOString()
    };

    cl.evolution.changes[domain].unshift(record);
    cl.evolution.timeline.unshift(record);
    cl.evolution.currentStage = stageName;

    if (domain === 'phonotactics' && rule.note) {
      cl.phonologySummary = [cl.phonologySummary, `[${stageName}] ${rule.note}`].filter(Boolean).join('\n');
    } else if ((domain === 'grammar' || domain === 'constructions') && rule.note) {
      cl.morphosyntaxSummary = [cl.morphosyntaxSummary, `[${stageName}] ${rule.note}`].filter(Boolean).join('\n');
    }

    window.StudioStore?.saveNow?.();
    return { affectedCount: preview.length, record, preview };
  }

  function restoreSnapshot(cl, snapshotId) {
    const ev = ensureEvolutionState(cl);
    const snap = ev.snapshots.find((s) => s.id === snapshotId);
    if (!snap) return false;
    cl.lexicon = JSON.parse(JSON.stringify(snap.lexicon || []));
    cl.phonologySummary = snap.phonologySummary || '';
    cl.morphosyntaxSummary = snap.morphosyntaxSummary || '';
    ev.currentStage = snap.stageName;
    window.StudioStore?.saveNow?.();
    return true;
  }

  function renderEvolutionPanel(container, cl, callbacks = {}) {
    if (!container || !cl) return;
    const ev = ensureEvolutionState(cl);

    let draftDomain = 'phonotactics';
    let draftStage = `Stage ${ev.timeline.length + 1}`;
    let draftLabel = '';
    let draftPattern = '';
    let draftReplacement = '';
    let draftIsRegex = true;
    let draftPosFilter = '';
    let draftSemanticShift = '';
    let draftNote = '';
    let draftPreserveOld = true;
    let lastPreview = [];
    let lastStatus = '';

    const draw = () => {
      const currentRule = {
        label: draftLabel || `${draftPattern} → ${draftReplacement}`,
        domain: draftDomain,
        pattern: draftPattern,
        replacement: draftReplacement,
        isRegex: draftIsRegex,
        posFilter: draftPosFilter,
        semanticShift: draftSemanticShift,
        note: draftNote
      };

      container.innerHTML = `
        <div class="card" style="border-left:4px solid #f59e0b;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">⏳ Diachronic Evolution Studio — ${escapeHtml(cl.name)}</h3>
              <div style="font-size:11.5px;color:var(--muted);">
                Current Stage: <strong>${escapeHtml(ev.currentStage)}</strong> • Track phonotactics, grammar, constructions & semantics and apply batch lexicon changes.
              </div>
            </div>
            <span class="pill">${ev.timeline.length} Evolution Events • ${ev.snapshots.length} Snapshots</span>
          </div>

          <div class="row" style="gap:6px;margin-bottom:8px;">
            <select id="ev-preset" style="flex:1;font-size:12px;">
              <option value="">— Load Evolution Pattern Preset —</option>
              ${PRESET_EVOLUTION_RULES.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.label)}</option>`).join('')}
            </select>
            <select id="ev-domain" style="font-weight:700;">
              <option value="phonotactics" ${draftDomain === 'phonotactics' ? 'selected' : ''}>Phonotactics</option>
              <option value="grammar" ${draftDomain === 'grammar' ? 'selected' : ''}>Grammar</option>
              <option value="constructions" ${draftDomain === 'constructions' ? 'selected' : ''}>Constructions</option>
              <option value="semantics" ${draftDomain === 'semantics' ? 'selected' : ''}>Semantics</option>
            </select>
            <input id="ev-stage" value="${escapeHtml(draftStage)}" placeholder="Stage Name" style="width:165px;" />
          </div>

          <div class="row" style="gap:6px;margin-bottom:8px;">
            <input id="ev-label" value="${escapeHtml(draftLabel)}" placeholder="Change Label (e.g., Intervocalic Lenition)" style="flex:1;" />
            <input id="ev-pattern" class="mono" value="${escapeHtml(draftPattern)}" placeholder="Pattern (e.g. ([ptk])(?=[aeiou]))" style="flex:1;" />
            <input id="ev-repl" class="mono" value="${escapeHtml(draftReplacement)}" placeholder="Replacement (e.g. $1 or g)" style="width:155px;" />
            <input id="ev-pos" class="mono" value="${escapeHtml(draftPosFilter)}" placeholder="POS filter (opt)" style="width:110px;" />
            <label style="font-size:11.5px;cursor:pointer;"><input type="checkbox" id="ev-regex" ${draftIsRegex ? 'checked' : ''} /> Regex</label>
          </div>

          <div class="row" style="gap:6px;margin-bottom:8px;">
            <input id="ev-sem" value="${escapeHtml(draftSemanticShift)}" placeholder="Semantic shift note to append (optional)" style="flex:1;" />
            <input id="ev-note" value="${escapeHtml(draftNote)}" placeholder="Sketch/grammar timeline note (optional)" style="flex:1;" />
          </div>

          <div class="row" style="justify-content:space-between;">
            <label style="font-size:11.5px;cursor:pointer;">
              <input type="checkbox" id="ev-keep-var" ${draftPreserveOld ? 'checked' : ''} /> Save pre-change forms as archaic variants
            </label>
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ghost" id="ev-preview">👁️ Dry-Run Preview</button>
              <button type="button" class="btn" id="ev-apply">⚡ Apply to Whole Lexicon</button>
            </div>
          </div>

          ${lastStatus ? `<div style="margin-top:8px;font-size:12px;color:#0284c7;"><strong>${escapeHtml(lastStatus)}</strong></div>` : ''}

          ${
            lastPreview.length
              ? `<div style="margin-top:10px;max-height:180px;overflow:auto;">
                  <table>
                    <thead><tr><th>Lexeme ID</th><th>Form Change</th><th>Gloss Change</th><th>Semantic Shift</th></tr></thead>
                    <tbody>
                      ${lastPreview
                        .map(
                          (p) => `<tr>
                            <td class="mono">${escapeHtml(p.id)}</td>
                            <td class="mono">${escapeHtml(p.oldForm)} → <strong>${escapeHtml(p.newForm)}</strong></td>
                            <td class="mono">${p.glossChanged ? `${escapeHtml(p.oldGloss)} → ${escapeHtml(p.newGloss)}` : escapeHtml(p.oldGloss)}</td>
                            <td>${escapeHtml(p.semanticShift || '—')}</td>
                          </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : ''
          }
        </div>

        <div class="grid-2" style="align-items:start;">
          <div class="card">
            <h3 style="margin-top:0;">📜 Evolution Timeline (${ev.timeline.length})</h3>
            ${
              ev.timeline.length
                ? ev.timeline
                    .map(
                      (item) => `
                  <div class="card" style="padding:8px 10px;margin-bottom:6px;border-left:3px solid #0284c7;">
                    <div class="row" style="justify-content:space-between;">
                      <strong>${escapeHtml(item.stageName)}</strong>
                      <span class="pill">${escapeHtml(item.domain)} • ${item.affectedCount} lexemes</span>
                    </div>
                    <div style="font-size:12px;margin-top:3px;">${escapeHtml(item.summary)}</div>
                    <div class="mono" style="font-size:10.5px;color:var(--muted);">${escapeHtml(item.timestamp)}</div>
                  </div>`
                    )
                    .join('')
                : '<p style="color:var(--muted);font-size:12px;">No evolution events recorded yet.</p>'
            }
          </div>

          <div class="card">
            <h3 style="margin-top:0;">📸 Rollback Snapshots (${ev.snapshots.length})</h3>
            ${
              ev.snapshots.length
                ? ev.snapshots
                    .map(
                      (s) => `
                  <div class="row" style="justify-content:space-between;padding:6px 8px;border-bottom:1px solid var(--td-border);">
                    <div>
                      <strong>${escapeHtml(s.stageName)}</strong>
                      <div class="mono" style="font-size:10.5px;color:var(--muted);">${(s.lexicon || []).length} lexemes • ${escapeHtml(s.createdAt)}</div>
                    </div>
                    <button type="button" class="btn ghost ev-restore" data-sid="${escapeHtml(s.id)}" style="padding:2px 8px;font-size:11px;">Restore</button>
                  </div>`
                    )
                    .join('')
                : '<p style="color:var(--muted);font-size:12px;">Snapshots are created automatically before batch lexicon evolution.</p>'
            }
          </div>
        </div>
      `;

      container.querySelector('#ev-preset').onchange = (e) => {
        const p = PRESET_EVOLUTION_RULES.find((x) => x.id === e.target.value);
        if (!p) return;
        draftDomain = p.domain;
        draftLabel = p.label;
        draftPattern = p.pattern;
        draftReplacement = typeof p.replacement === 'string' ? p.replacement : '';
        draftIsRegex = p.isRegex;
        draftPosFilter = p.posFilter || '';
        draftSemanticShift = p.semanticShift || '';
        draftNote = p.note || '';
        draw();
      };

      container.querySelector('#ev-domain').onchange = (e) => { draftDomain = e.target.value; };
      container.querySelector('#ev-stage').oninput = (e) => { draftStage = e.target.value; };
      container.querySelector('#ev-label').oninput = (e) => { draftLabel = e.target.value; };
      container.querySelector('#ev-pattern').oninput = (e) => { draftPattern = e.target.value; };
      container.querySelector('#ev-repl').oninput = (e) => { draftReplacement = e.target.value; };
      container.querySelector('#ev-pos').oninput = (e) => { draftPosFilter = e.target.value; };
      container.querySelector('#ev-regex').onchange = (e) => { draftIsRegex = e.target.checked; };
      container.querySelector('#ev-sem').oninput = (e) => { draftSemanticShift = e.target.value; };
      container.querySelector('#ev-note').oninput = (e) => { draftNote = e.target.value; };
      container.querySelector('#ev-keep-var').onchange = (e) => { draftPreserveOld = e.target.checked; };

      container.querySelector('#ev-preview').onclick = () => {
        const preset = PRESET_EVOLUTION_RULES.find((x) => x.label === draftLabel && typeof x.replacement === 'function');
        const ruleToUse = preset && draftReplacement === '' ? preset : currentRule;
        lastPreview = previewLexiconEvolution(cl, ruleToUse);
        lastStatus = `Dry-run preview: ${lastPreview.length} lexeme(s) would change.`;
        draw();
      };

      container.querySelector('#ev-apply').onclick = () => {
        const preset = PRESET_EVOLUTION_RULES.find((x) => x.label === draftLabel && typeof x.replacement === 'function');
        const ruleToUse = preset && draftReplacement === '' ? preset : currentRule;
        const res = applyLexiconEvolution(cl, ruleToUse, {
          stageName: draftStage,
          preserveOldAsVariant: draftPreserveOld
        });
        lastPreview = res.preview;
        lastStatus = `Applied "${res.record.summary}" to ${res.affectedCount} lexeme(s) (${res.record.stageName}).`;
        callbacks.onEvolutionApplied?.(res);
        draw();
      };

      container.querySelectorAll('.ev-restore').forEach((btn) => {
        btn.onclick = () => {
          if (restoreSnapshot(cl, btn.dataset.sid)) {
            lastStatus = `Restored snapshot "${cl.evolution.currentStage}".`;
            callbacks.onEvolutionApplied?.();
            draw();
          }
        };
      });
    };

    draw();
  }

  return {
    ensureEvolutionState,
    normalizeVariantEntry,
    getVariantForms,
    formatVariantEnvSummary,
    addVariantRule,
    resolveVariantForContext,
    previewLexiconEvolution,
    applyLexiconEvolution,
    restoreSnapshot,
    renderEvolutionPanel
  };
})();