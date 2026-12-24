// web/app/ai_agent_ui.js
// Reusable UI for the model-agnostic AiAgentBridge.
// Lets users import/switch AI manifests, bind an ASR provider, inspect per-language
// bound subsystems (mOWL walks, Word2Vec + mOWL embeddings, parsing/glossing, ASR),
// cancel active runs, and test agent turns without cross-language context bleed.

window.AiAgentUI = (() => {
  const historyByScope = new Map(); // scopeKey -> [{ role, content }]
  const lastTurnByScope = new Map(); // scopeKey -> lastTurnResult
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
    const activeScope = scopeKey || `lang:${status.langKey || 'default'}`;
    const sessionHistory = getScopeHistory(activeScope);
    const lastTurnResult = lastTurnByScope.get(activeScope) || null;
    const models = bridge.listModels();
    const asrModels = models.filter((m) => m.capabilities?.asr);
    const bindings = status.bindings;

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #0ea5e9;margin-bottom:10px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div>
            <h3 style="margin:0;">🤖 AI Agent & Model Import Bridge</h3>
            <div style="font-size:11.5px;color:var(--muted);">
              Scope: <span class="pill">${escapeHtml(status.langKey || activeScope)}</span> •
              ${
                status.hasImportedModel
                  ? `Active: <strong>${escapeHtml(status.activeModel.name)}</strong> (${escapeHtml(status.activeModel.provider)})`
                  : 'No AI model downloaded/imported yet — symbolic parsing, mOWL walk config & embeddings stay ready.'
              }
            </div>
          </div>
          <div class="row" style="gap:6px;">
            <span class="pill">${models.length} Imported</span>
            <span class="pill">Active Runs: ${status.activeRuns}</span>
            <button type="button" class="btn danger" id="ai-cancel-btn" ${isRunning || status.activeRuns ? '' : 'disabled'} style="padding:4px 9px;font-size:11.5px;">⏹ Cancel Run</button>
          </div>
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
              <input id="ai-imp-endpoint" class="mono" placeholder="Endpoint URL (optional if not downloaded)" style="flex:1;min-width:160px;" />
              <input id="ai-imp-tag" class="mono" placeholder="Model Tag / GGUF" style="width:140px;" />
            </div>
            <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;">
              <div class="row" style="gap:8px;font-size:11px;">
                <label><input type="checkbox" id="ai-cap-chat" checked /> Chat</label>
                <label><input type="checkbox" id="ai-cap-gloss" checked /> Gloss</label>
                <label><input type="checkbox" id="ai-cap-syntax" checked /> Syntax</label>
                <label><input type="checkbox" id="ai-cap-asr" /> ASR</label>
                <label><input type="checkbox" id="ai-cap-emb" checked /> Embeddings</label>
              </div>
              <button type="button" class="btn" id="ai-imp-btn" style="padding:3px 9px;font-size:11px;">+ Import AI</button>
            </div>
          </div>

          <div class="card" style="padding:8px 10px;margin-bottom:0;background:var(--table-bg);">
            <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Subsystem Bindings (${escapeHtml(status.langKey || 'scoped')})</div>
            <div class="row" style="gap:10px;flex-wrap:wrap;font-size:11.5px;margin-bottom:6px;">
              <label><input type="checkbox" id="ai-bind-walks" ${bindings.mowlWalks.enabled ? 'checked' : ''} /> mOWL Walks (${status.modules.MowlRandomWalker ? 'ready' : 'missing'})</label>
              <label><input type="checkbox" id="ai-bind-emb" ${bindings.embeddings.enabled ? 'checked' : ''} /> Word2Vec/mOWL (${status.embeddings.wordVectors} vecs)</label>
              <label><input type="checkbox" id="ai-bind-parse" ${bindings.parser.enabled ? 'checked' : ''} /> Parser & Gloss (${status.modules.ConlangParserCore ? 'active' : 'stub'})</label>
              <label><input type="checkbox" id="ai-bind-asr" ${bindings.asr.enabled ? 'checked' : ''} /> ASR Adapter</label>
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
            </div>
          </div>
        </div>

        <div class="row" style="gap:6px;margin-bottom:8px;">
          <select id="ai-mode-sel" style="font-weight:700;">
            <option value="agent">General Agent</option>
            <option value="conlang-qa">Conlang / L2 Q&A</option>
            <option value="gloss-syntax">Gloss & Syntax Parse</option>
            <option value="asr-gloss">ASR → Gloss</option>
          </select>
          <input id="ai-prompt-inp" placeholder="Ask the agent in ${escapeHtml(status.langKey || 'active language')}, enter text to gloss/parse, or test ASR..." style="flex:1;" />
          <button type="button" class="btn" id="ai-run-btn" ${isRunning ? 'disabled' : ''}>${isRunning ? 'Running...' : '▶ Run Turn'}</button>
        </div>

        <div id="ai-turn-out" class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;white-space:pre-wrap;max-height:240px;overflow:auto;">${
          lastTurnResult
            ? escapeHtml(JSON.stringify(lastTurnResult, null, 2))
            : `Ready for scope "${escapeHtml(activeScope)}". Import an AI when available, or run a turn to inspect parser/walk/Word2Vec/ASR bindings.`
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
        modelTag: modelTag || name,
        capabilities: {
          chat: container.querySelector('#ai-cap-chat').checked,
          gloss: container.querySelector('#ai-cap-gloss').checked,
          syntax: container.querySelector('#ai-cap-syntax').checked,
          asr: container.querySelector('#ai-cap-asr').checked,
          embeddings: container.querySelector('#ai-cap-emb').checked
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

    const remBtn = container.querySelector('#ai-rem-btn');
    if (remBtn && status.activeModel) {
      remBtn.onclick = () => {
        bridge.removeModel(status.activeModel.id);
        opts.onChanged?.();
        render(container, opts);
      };
    }

    const syncBindings = () => {
      bridge.updateBindings({
        mowlWalks: { enabled: container.querySelector('#ai-bind-walks').checked },
        embeddings: { enabled: container.querySelector('#ai-bind-emb').checked },
        parser: { enabled: container.querySelector('#ai-bind-parse').checked },
        asr: { enabled: container.querySelector('#ai-bind-asr').checked }
      });
    };
    for (const id of ['#ai-bind-walks', '#ai-bind-emb', '#ai-bind-parse', '#ai-bind-asr']) {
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

      const res = await bridge.runAgentTurn({
        runId: lastRunId,
        message: msg,
        history: sessionHistory.slice(-6),
        scopeKey: activeScope,
        conlang,
        parser,
        langCode: langCode || status.langKey,
        ttlBody,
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