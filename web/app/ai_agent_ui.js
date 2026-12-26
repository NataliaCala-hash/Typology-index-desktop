// web/app/ai_agent_ui.js
// Reusable UI for the model-agnostic AiAgentBridge.
// Lets users import/switch AI manifests, bind ASR & phone-alignment providers,
// toggle LIFT/alignment/domain/HPSG Syntax Guardrails context & subsystem bindings,
// inspect per-language bound subsystems (mOWL walks, Word2Vec + mOWL embeddings,
// FLEx dictionary, parsing/glossing, HPSG syntax guardrails, ASR, phone alignment),
// cancel active runs, and test agent turns with guardrail pass/violation diagnostics
// without cross-language context bleed.

window.AiAgentUI = (() => {
  const historyByScope = new Map(); // scopeKey -> [{ role, content }]
  const lastTurnByScope = new Map(); // scopeKey -> lastTurnResult
  const contextTogglesByScope = new Map(); // scopeKey -> { lift: bool, alignment: bool, domain: bool, guardrails: bool }
  let lastRunId = null;
  let isRunning = false;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getScopeHistory(key) {
    const k = key || 'default';
    if (!historyByScope.has(k)) historyByScope.set(k, []);
    return historyByScope.get(k);
  }

  function getContextToggles(key) {
    const k = key || 'default';
    if (!contextTogglesByScope.has(k)) {
      contextTogglesByScope.set(k, { lift: true, alignment: true, domain: true, guardrails: true });
    }
    return contextTogglesByScope.get(k);
  }

  function renderGuardrailDiagnosticsHtml(report) {
    if (!report) return '';
    const viols = Array.isArray(report.violations) ? report.violations : [];
    const activeTotal = report.activeCounts?.total ??
      ((report.activeCounts?.grammar || 0) +
       (report.activeCounts?.phonotactics || 0) +
       (report.activeCounts?.infoStructure || 0));

    if (report.enabled === false) {
      return `<div style="margin-bottom:6px;padding:5px 8px;border-radius:4px;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;font-family:sans-serif;font-size:11px;">⚖️ <strong>Syntax Guardrails Disabled</strong> (${activeTotal} compiled in parser)</div>`;
    }

    const passed = report.passed !== false && viols.length === 0;
    if (passed) {
      return `<div style="margin-bottom:6px;padding:5px 8px;border-radius:4px;background:#dcfce7;color:#166534;border:1px solid #86efac;font-family:sans-serif;font-size:11px;">✅ <strong>HPSG Syntax Guardrails Passed</strong> (${activeTotal} active: ${report.activeCounts?.grammar ?? 0} gram • ${report.activeCounts?.phonotactics ?? 0} phon • ${report.activeCounts?.infoStructure ?? 0} info-str)</div>`;
    }

    return `
      <div style="margin-bottom:6px;padding:6px 8px;border-radius:4px;background:#fef2f2;color:#991b1b;border:1px solid #fca5a5;font-family:sans-serif;font-size:11px;white-space:normal;">
        <div style="font-weight:700;margin-bottom:4px;">⚠️ HPSG Syntax Guardrail Violations (${viols.length} failed / ${activeTotal} active)</div>
        ${viols
          .map(
            (v) => `
          <div style="margin-bottom:3px;line-height:1.35;">
            <span class="pill" style="font-size:9.5px;background:#fee2e2;color:#991b1b;">${escapeHtml((v.domain || 'grammar').toUpperCase())}</span>
            <strong>${escapeHtml(v.constraintName || v.constraintId || 'Constraint')}:</strong>
            ${escapeHtml(v.message)}
            ${v.repairHint ? `<em style="color:#7f1d1d;"> (Hint: ${escapeHtml(v.repairHint)})</em>` : ''}
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  function render(container, opts = {}) {
    const bridge = window.AiAgentBridge;
    if (!container || !bridge) {
      if (container) {
        container.innerHTML = `<div class="card"><p style="color:var(--muted);">AiAgentBridge is not loaded.</p></div>`;
      }
      return;
    }

    const scopeKey = opts.scopeKey || '';
    const conlang = opts.conlang || null;
    const parser = opts.parser || null;
    const langCode = opts.langCode || '';
    const ttlBody = opts.ttlBody || '';
    const status = bridge.getStatusSummary(scopeKey, parser, conlang);
    const activeScope = scopeKey || status.scopeKey || `lang:${status.langKey || 'default'}`;
    const sessionHistory = getScopeHistory(activeScope);
    const lastTurnResult = lastTurnByScope.get(activeScope) || null;
    const ctxToggles = getContextToggles(activeScope);
    const models = bridge.listModels();
    const asrModels = models.filter((m) => m.capabilities?.asr);
    const alignModels = models.filter((m) => m.capabilities?.phoneAlignment || m.alignmentEndpoint);
    const bindings = status.bindings;
    const flex = status.flexDictionary || {};
    const caps = status.capabilities || {};
    const guardrails = status.syntaxGuardrails || {
      enabled: bindings.syntaxGuardrails?.enabled !== false,
      totalActive: 0
    };
    const alignmentsList = Array.isArray(opts.alignments) ? opts.alignments : [];

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #0ea5e9;margin-bottom:10px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <div>
            <h3 style="margin:0;">🤖 AI Agent & Model Import Bridge</h3>
            <div style="font-size:11.5px;color:var(--muted);">
              Scope: <span class="pill">${escapeHtml(status.langKey || activeScope)}</span> •
              ${
                status.hasImportedModel
                  ? `Active: <strong>${escapeHtml(status.activeModel.name)}</strong> (${escapeHtml(status.activeModel.provider)})`
                  : 'No AI model downloaded/imported yet — symbolic parsing, HPSG guardrails, mOWL walk config & embeddings stay ready.'
              }
            </div>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <span class="pill">${models.length} Imported</span>
            <span class="pill">Active Runs: ${status.activeRuns}</span>
            <button type="button" class="btn danger" id="ai-cancel-btn" ${isRunning || status.activeRuns ? '' : 'disabled'} style="padding:4px 9px;font-size:11.5px;">⏹ Cancel Run</button>
          </div>
        </div>

        <!-- Quick Context Pills & Toggles (LIFT, Alignment, Domain, Syntax Guardrails) -->
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px;padding:6px 8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:5px;font-size:11px;">
          <label class="pill" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
            <input type="checkbox" id="ai-ctx-guardrails" ${ctxToggles.guardrails ? 'checked' : ''} />
            ⚖️ Guardrails: ${guardrails.totalActive ?? 0} active
          </label>
          <label class="pill" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
            <input type="checkbox" id="ai-ctx-lift" ${ctxToggles.lift ? 'checked' : ''} />
            📖 LIFT/FLEx: ${flex.entryCount ?? 0} entries • ${flex.senseCount ?? 0} senses
          </label>
          <label class="pill" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
            <input type="checkbox" id="ai-ctx-align" ${ctxToggles.alignment ? 'checked' : ''} />
            ⏱ Alignment: ${alignmentsList.length ? `${alignmentsList.length} spans` : (caps.phoneAlignment ? 'bound' : 'ready')}
          </label>
          <label class="pill" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
            <input type="checkbox" id="ai-ctx-domain" ${ctxToggles.domain ? 'checked' : ''} />
            🌐 Rev/Domain: ${flex.reversalCount ?? 0} rev • ${flex.domainCount ?? 0} dom
          </label>
          <span class="pill">🧠 mOWL: ${caps.mowlWalks ? 'on' : 'off'}</span>
          <span class="pill">🧬 Vecs: ${status.embeddings?.wordVectors ?? 0}</span>
          <span class="pill">🎙 ASR: ${caps.asr ? 'on' : 'stub'}</span>
        </div>

        <div class="grid-2" style="gap:8px;margin-bottom:10px;">
          <div class="card" style="padding:8px 10px;margin-bottom:0;background:var(--table-bg);">
            <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Import Downloaded AI Manifest / Endpoint</div>
            <div class="row" style="gap:5px;flex-wrap:wrap;margin-bottom:6px;">
              <input id="ai-imp-name" placeholder="Model Name (e.g. Huihui-Qwen3.5-9B)" style="flex:1;min-width:130px;" />
              <select id="ai-imp-provider">
                <option value="ollama">ollama</option>
                <option value="llama-server">llama-server</option>
                <option value="openai-compatible">openai-compatible</option>
                <option value="ipc-worker">ipc-worker</option>
                <option value="custom">custom</option>
              </select>
            </div>
            <div class="row" style="gap:5px;flex-wrap:wrap;margin-bottom:6px;">
              <input id="ai-imp-endpoint" class="mono" placeholder="Endpoint URL (optional if not downloaded)" style="flex:1;min-width:150px;" />
              <input id="ai-imp-align-ep" class="mono" placeholder="Alignment Endpoint (optional)" style="width:165px;" />
              <input id="ai-imp-tag" class="mono" placeholder="Model Tag / GGUF" style="width:130px;" />
            </div>
            <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;">
              <div class="row" style="gap:8px;font-size:11px;flex-wrap:wrap;">
                <label><input type="checkbox" id="ai-cap-chat" checked /> Chat</label>
                <label><input type="checkbox" id="ai-cap-gloss" checked /> Gloss</label>
                <label><input type="checkbox" id="ai-cap-syntax" checked /> Syntax</label>
                <label><input type="checkbox" id="ai-cap-asr" /> ASR</label>
                <label><input type="checkbox" id="ai-cap-align" /> Align</label>
                <label><input type="checkbox" id="ai-cap-emb" checked /> Embeddings</label>
                <label><input type="checkbox" id="ai-cap-flex" checked /> LIFT/FLEx</label>
              </div>
              <button type="button" class="btn" id="ai-imp-btn" style="padding:3px 9px;font-size:11px;">+ Import AI</button>
            </div>
          </div>

          <div class="card" style="padding:8px 10px;margin-bottom:0;background:var(--table-bg);">
            <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Subsystem Bindings (${escapeHtml(status.langKey || 'scoped')})</div>
            <div class="row" style="gap:10px;flex-wrap:wrap;font-size:11.5px;margin-bottom:6px;">
              <label><input type="checkbox" id="ai-bind-guardrails" ${bindings.syntaxGuardrails?.enabled !== false ? 'checked' : ''} /> Syntax Guardrails (${status.modules?.HpsgConstraintCompiler ? `${guardrails.totalActive ?? 0} active` : 'stub'})</label>
              <label><input type="checkbox" id="ai-bind-walks" ${bindings.mowlWalks.enabled ? 'checked' : ''} /> mOWL Walks (${status.modules.MowlRandomWalker ? 'ready' : 'missing'})</label>
              <label><input type="checkbox" id="ai-bind-emb" ${bindings.embeddings.enabled ? 'checked' : ''} /> Word2Vec/mOWL (${status.embeddings.wordVectors} vecs)</label>
              <label><input type="checkbox" id="ai-bind-parse" ${bindings.parser.enabled ? 'checked' : ''} /> Parser & Gloss (${status.modules.ConlangParserCore ? 'active' : 'stub'})</label>
              <label><input type="checkbox" id="ai-bind-asr" ${bindings.asr.enabled ? 'checked' : ''} /> ASR Adapter</label>
              <label><input type="checkbox" id="ai-bind-align" ${bindings.phoneAlignment?.enabled !== false ? 'checked' : ''} /> Phone Align</label>
              <label><input type="checkbox" id="ai-bind-flex" ${bindings.flexDictionary?.enabled !== false ? 'checked' : ''} /> FLEx/LIFT</label>
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:5px;">
              <select id="ai-active-sel" style="flex:1;font-size:11.5px;">
                <option value="">(No active chat/gloss model)</option>
                ${models.map((m) => `<option value="${escapeHtml(m.id)}" ${m.id === status.activeModel?.id ? 'selected' : ''}>${escapeHtml(m.name)} [${escapeHtml(m.provider)}]</option>`).join('')}
              </select>
              ${status.activeModel ? `<button type="button" class="btn danger" id="ai-rem-btn" style="padding:3px 8px;font-size:11px;">Remove</button>` : ''}
            </div>
            <div class="row" style="gap:6px;flex-wrap:wrap;">
              <select id="ai-asr-sel" style="flex:1;font-size:11.5px;">
                <option value="">ASR Provider: Default / Electron IPC</option>
                ${asrModels.map((m) => `<option value="${escapeHtml(m.id)}" ${m.id === bindings.asr.providerId ? 'selected' : ''}>ASR: ${escapeHtml(m.name)}</option>`).join('')}
              </select>
              <select id="ai-align-sel" style="flex:1;font-size:11.5px;">
                <option value="">Align Provider: TextGrid / IPC</option>
                ${alignModels.map((m) => `<option value="${escapeHtml(m.id)}" ${m.id === bindings.phoneAlignment?.providerId ? 'selected' : ''}>Align: ${escapeHtml(m.name)}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <div class="row" style="gap:6px;margin-bottom:8px;">
          <select id="ai-mode-sel" style="font-weight:700;">
            <option value="agent">General Agent</option>
            <option value="conlang-qa">Conlang / L2 Q&A</option>
            <option value="gloss-syntax">Gloss & Syntax Parse</option>
            <option value="asr-gloss">ASR → Gloss</option>
            <option value="align-phones">Align Phones & Gloss</option>
          </select>
          <input id="ai-prompt-inp" placeholder="Ask the agent in ${escapeHtml(status.langKey || 'active language')}, enter text to gloss/parse, or test ASR..." style="flex:1;" />
          <button type="button" class="btn" id="ai-run-btn" ${isRunning ? 'disabled' : ''}>${isRunning ? 'Running...' : '▶ Run Turn'}</button>
        </div>

        <div id="ai-turn-out" class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;white-space:pre-wrap;max-height:260px;overflow:auto;">${
          lastTurnResult
            ? `${renderGuardrailDiagnosticsHtml(lastTurnResult.guardrailReport)}${escapeHtml(JSON.stringify(lastTurnResult, null, 2))}`
            : `Ready for scope "${escapeHtml(activeScope)}". Import an AI when available, or run a turn to inspect HPSG guardrails/LIFT/alignment/domain/parser/walk/Word2Vec/ASR bindings.`
        }</div>
      </div>
    `;

    container.querySelector('#ai-imp-btn').onclick = () => {
      const name = container.querySelector('#ai-imp-name').value.trim();
      const modelTag = container.querySelector('#ai-imp-tag').value.trim();
      if (!name && !modelTag) return;
      const rec = bridge.importAiModel({
        name: name || modelTag,
        provider: container.querySelector('#ai-imp-provider').value,
        endpoint: container.querySelector('#ai-imp-endpoint').value.trim(),
        alignmentEndpoint: container.querySelector('#ai-imp-align-ep').value.trim(),
        modelTag: modelTag || name,
        capabilities: {
          chat: container.querySelector('#ai-cap-chat').checked,
          gloss: container.querySelector('#ai-cap-gloss').checked,
          syntax: container.querySelector('#ai-cap-syntax').checked,
          asr: container.querySelector('#ai-cap-asr').checked,
          phoneAlignment: container.querySelector('#ai-cap-align').checked,
          embeddings: container.querySelector('#ai-cap-emb').checked,
          flexDictionary: container.querySelector('#ai-cap-flex').checked
        }
      });
      bridge.setActiveModel(rec.id);
      opts.onChanged?.(rec);
      render(container, opts);
    };

    const sel = container.querySelector('#ai-active-sel');
    if (sel) {
      sel.onchange = () => {
        bridge.setActiveModel(sel.value || null);
        opts.onChanged?.();
        render(container, opts);
      };
    }

    const asrSel = container.querySelector('#ai-asr-sel');
    if (asrSel) {
      asrSel.onchange = () => {
        bridge.setAsrProvider?.(asrSel.value || null);
        opts.onChanged?.();
        render(container, opts);
      };
    }

    const alignSel = container.querySelector('#ai-align-sel');
    if (alignSel) {
      alignSel.onchange = () => {
        bridge.setPhoneAlignmentProvider?.(alignSel.value || null);
        opts.onChanged?.();
        render(container, opts);
      };
    }

    const remBtn = container.querySelector('#ai-rem-btn');
    if (remBtn && status.activeModel) {
      remBtn.onclick = () => {
        bridge.removeModel(status.activeModel.id);
        opts.onChanged?.();
        render(container, opts);
      };
    }

    const syncCtxToggles = () => {
      ctxToggles.guardrails = container.querySelector('#ai-ctx-guardrails').checked;
      ctxToggles.lift = container.querySelector('#ai-ctx-lift').checked;
      ctxToggles.alignment = container.querySelector('#ai-ctx-align').checked;
      ctxToggles.domain = container.querySelector('#ai-ctx-domain').checked;
      opts.onContextTogglesChanged?.({ ...ctxToggles });
    };
    for (const id of ['#ai-ctx-guardrails', '#ai-ctx-lift', '#ai-ctx-align', '#ai-ctx-domain']) {
      container.querySelector(id).onchange = syncCtxToggles;
    }

    const syncBindings = () => {
      bridge.updateBindings({
        syntaxGuardrails: { enabled: container.querySelector('#ai-bind-guardrails').checked },
        mowlWalks: { enabled: container.querySelector('#ai-bind-walks').checked },
        embeddings: { enabled: container.querySelector('#ai-bind-emb').checked },
        parser: { enabled: container.querySelector('#ai-bind-parse').checked },
        asr: { enabled: container.querySelector('#ai-bind-asr').checked },
        phoneAlignment: { enabled: container.querySelector('#ai-bind-align').checked },
        flexDictionary: { enabled: container.querySelector('#ai-bind-flex').checked }
      });
    };
    for (const id of [
      '#ai-bind-guardrails',
      '#ai-bind-walks',
      '#ai-bind-emb',
      '#ai-bind-parse',
      '#ai-bind-asr',
      '#ai-bind-align',
      '#ai-bind-flex'
    ]) {
      container.querySelector(id).onchange = syncBindings;
    }

    container.querySelector('#ai-cancel-btn').onclick = () => {
      if (lastRunId) bridge.cancelRun(lastRunId);
      bridge.cancelAllRuns();
      isRunning = false;
      render(container, opts);
    };

    container.querySelector('#ai-run-btn').onclick = async () => {
      const msg = container.querySelector('#ai-prompt-inp').value.trim();
      const mode = container.querySelector('#ai-mode-sel').value;
      lastRunId = `run-${Date.now()}`;
      isRunning = true;
      render(container, opts);

      const guardrailsEnabled = ctxToggles.guardrails && bindings.syntaxGuardrails?.enabled !== false;
      const res = await bridge.runAgentTurn({
        runId: lastRunId,
        message: msg,
        history: sessionHistory.slice(-6),
        scopeKey: activeScope,
        conlang: ctxToggles.lift || ctxToggles.domain ? conlang : null,
        parser,
        langCode: langCode || status.langKey,
        ttlBody: ctxToggles.domain ? ttlBody : '',
        alignments: ctxToggles.alignment && alignmentsList.length ? alignmentsList : null,
        guardrailOverrides: { enabled: guardrailsEnabled },
        mode
      });

      isRunning = false;
      lastTurnByScope.set(activeScope, res);
      if (msg) sessionHistory.push({ role: 'user', content: msg });
      if (res?.reply) sessionHistory.push({ role: 'assistant', content: res.reply });
      opts.onTurnComplete?.(res);
      render(container, opts);
    };
  }

  return { render };
})();