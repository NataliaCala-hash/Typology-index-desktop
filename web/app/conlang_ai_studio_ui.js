// web/app/conlang_ai_studio_ui.js
// Split UI module for StudioConlang's AI Tutor, Agent, Proposals & Natural-Language Trainer.

window.ConlangAiStudioUI = (() => {
  const historyByScope = new Map();
  const lastTurnByScope = new Map();
  const lastNatTurnByLang = new Map();
  let busy = false;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getHistory(scopeKey) {
    const k = scopeKey || 'default';
    if (!historyByScope.has(k)) historyByScope.set(k, []);
    return historyByScope.get(k);
  }

  function renderAiAgentTab(body, outerContainer, cl, parser, callbacks = {}) {
    const bridge = window.ConlangAiBridge;
    const agentBridge = window.AiAgentBridge;
    if (!body || !cl || !bridge) {
      if (body) {
        body.innerHTML = `<div class="card"><p style="color:var(--muted);">ConlangAiBridge is not loaded.</p></div>`;
      }
      return;
    }

    const parserCode = bridge.resolveParserCode
      ? bridge.resolveParserCode(cl, parser)
      : (cl.parserCode || cl.languageCode || cl.id);
    const scopeKey = bridge.resolveScopeKey
      ? bridge.resolveScopeKey(cl, parser)
      : (window.MowlCorpusStore?.makeScopeKey?.('conlang', cl.id) || `conlang:${cl.id}`);

    const cfg = bridge.getConfig();
    const proposals = bridge.ensureProposalQueue(cl);
    const ttlBody = window.StudioOnto?.exportTurtle?.() || '';
    const activeNatCode = cl._natLangCode || cl.languageCode || parserCode || 'yua';
    const natProf = bridge.getNaturalLanguageProfile(activeNatCode);

    const agentHistory = getHistory(scopeKey);
    const lastConlangTurn = lastTurnByScope.get(scopeKey) || null;
    const lastNatLangTurn = lastNatTurnByLang.get(activeNatCode) || null;

    body.innerHTML = `
      <div class="card" style="border-left:4px solid #0ea5e9;margin-bottom:10px;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div>
            <h3 style="margin:0;">🤖 AI Tutor, Agent & FST-Verified Conlang Q&A — ${escapeHtml(cl.name)}</h3>
            <div style="font-size:11.5px;color:var(--muted);">
              Code: <span class="pill">${escapeHtml(parserCode)}</span> •
              Scope: <span class="mono">${escapeHtml(scopeKey)}</span> •
              Two-Tier Context Budget • Pending Proposals: <strong>${proposals.length}</strong>
            </div>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;font-size:11.5px;">
            <label>Tier 1 (mOWL) <input id="ai-t1" type="number" min="0" max="200" value="${cfg.tier1MowlBudget}" style="width:58px;" /></label>
            <label>Tier 2 (Topic) <input id="ai-t2" type="number" min="0" max="200" value="${cfg.tier2TopicBudget}" style="width:58px;" /></label>
            <label>Corpus <input id="ai-corp" type="number" min="0" max="50" value="${cfg.corpusExampleBudget}" style="width:54px;" /></label>
            <button type="button" class="btn ghost" id="ai-save-cfg" style="padding:3px 8px;font-size:11px;">Save Budget</button>
          </div>
        </div>

        <div id="ai-agent-bridge-host" style="margin-bottom:10px;"></div>

        <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <select id="ai-qa-mode" style="font-weight:700;">
            <option value="ask-question">Ask Conlang Question</option>
            <option value="answer-question">Answer / Converse in Conlang</option>
            <option value="gloss-and-respond">Gloss & Respond</option>
          </select>
          <input id="ai-qa-input" placeholder="Optional prompt/topic or conlang utterance..." style="flex:1;min-width:200px;" />
          <button type="button" class="btn" id="ai-qa-run" ${busy ? 'disabled' : ''}>${busy ? 'Running...' : '▶ Generate & Verify'}</button>
        </div>

        <div id="ai-qa-result" class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;white-space:pre-wrap;max-height:220px;overflow:auto;">${
          lastConlangTurn
            ? escapeHtml(JSON.stringify({
                parserCode,
                scopeKey,
                utterance: lastConlangTurn.utterance,
                translation: lastConlangTurn.translation,
                morphemes: lastConlangTurn.verified?.morphemeLine,
                gloss: lastConlangTurn.verified?.glossLine,
                unknownTokens: lastConlangTurn.verified?.unknownTokens,
                queuedProposals: (lastConlangTurn.queuedProposals || []).length,
                contextStats: lastConlangTurn.contextStats
              }, null, 2))
            : 'No verified conlang turn yet.'
        }</div>
      </div>

      <div class="grid-2" style="align-items:start;">
        <div class="card" style="border-left:4px solid #f59e0b;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">📥 Pending Lexicon Proposals (${proposals.length})</h3>
            <span class="pill">UNK Queue</span>
          </div>
          ${
            proposals.length
              ? proposals
                  .map(
                    (p) => `
                <div class="card" style="padding:8px 10px;margin-bottom:6px;" data-pid="${escapeHtml(p.id)}">
                  <div class="row" style="gap:5px;flex-wrap:wrap;margin-bottom:5px;">
                    <input class="prop-form mono" value="${escapeHtml(p.form)}" style="width:105px;font-weight:700;" />
                    <input class="prop-pos mono" value="${escapeHtml(p.pos)}" style="width:65px;" />
                    <input class="prop-gloss mono" value="${escapeHtml(p.gloss)}" style="flex:1;min-width:110px;" />
                    <button type="button" class="btn prop-approve" data-id="${escapeHtml(p.id)}" style="padding:2px 8px;font-size:11px;">Approve</button>
                    <button type="button" class="btn danger prop-reject" data-id="${escapeHtml(p.id)}" style="padding:2px 7px;font-size:11px;">Reject</button>
                  </div>
                  <div style="font-size:11px;color:var(--muted);">From: <code>${escapeHtml(p.sourceUtterance || '')}</code></div>
                </div>`
                  )
                  .join('')
              : '<p style="color:var(--muted);font-size:12px;">No pending UNK lexicon proposals.</p>'
          }
        </div>

        <div class="card" style="border-left:4px solid #10b981;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">🌐 Actual-Language Profile & Fragment Parser</h3>
            <span class="pill">${escapeHtml(activeNatCode)} • ${natProf.samples.length} Samples</span>
          </div>
          <div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap;">
            <input id="nat-code" value="${escapeHtml(activeNatCode)}" placeholder="Code (yua, fr, es)" style="width:85px;" />
            <input id="nat-sample" placeholder="Add training sentence (text || gloss || translation)" style="flex:1;min-width:170px;" />
            <button type="button" class="btn secondary" id="nat-train" style="padding:4px 8px;font-size:11px;">+ Train</button>
          </div>
          <div class="row" style="gap:6px;margin-bottom:6px;flex-wrap:wrap;">
            <select id="nat-mode">
              <option value="respond">Respond in Language</option>
              <option value="parse-fragment">Parse Fragment</option>
            </select>
            <input id="nat-prompt" placeholder="Prompt or text fragment to parse..." style="flex:1;min-width:170px;" />
            <button type="button" class="btn" id="nat-run" style="padding:4px 8px;font-size:11px;">▶ Run</button>
          </div>
          <div class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;white-space:pre-wrap;max-height:170px;overflow:auto;">${
            lastNatLangTurn ? escapeHtml(JSON.stringify(lastNatLangTurn, null, 2)) : 'Train samples or run a fragment parse.'
          }</div>
        </div>
      </div>
    `;

    if (agentBridge && window.AiAgentUI?.render) {
      window.AiAgentUI.render(body.querySelector('#ai-agent-bridge-host'), {
        scopeKey,
        conlang: cl,
        parser,
        langCode: parserCode,
        ttlBody,
        onChanged: () => callbacks.onParserChanged?.()
      });
    }

    body.querySelector('#ai-save-cfg').onclick = () => {
      bridge.saveConfig({
        tier1MowlBudget: Number(body.querySelector('#ai-t1').value) || 0,
        tier2TopicBudget: Number(body.querySelector('#ai-t2').value) || 0,
        corpusExampleBudget: Number(body.querySelector('#ai-corp').value) || 0
      });
      renderAiAgentTab(body, outerContainer, cl, parser, callbacks);
    };

    body.querySelector('#ai-qa-run').onclick = async () => {
      const mode = body.querySelector('#ai-qa-mode').value;
      const userInput = body.querySelector('#ai-qa-input').value.trim();
      busy = true;
      renderAiAgentTab(body, outerContainer, cl, parser, callbacks);
      const res = await bridge.generateConlangTurn({
        cl,
        parser,
        mode,
        userInput,
        history: agentHistory.slice(-6)
      });
      busy = false;
      lastTurnByScope.set(scopeKey, res);
      if (userInput) agentHistory.push({ role: 'user', content: userInput });
      if (res?.utterance) agentHistory.push({ role: 'assistant', content: res.utterance });
      callbacks.onLexiconChanged?.();
      renderAiAgentTab(body, outerContainer, cl, parser, callbacks);
    };

    body.querySelectorAll('.prop-approve').forEach((btn) => {
      btn.onclick = () => {
        const card = btn.closest('[data-pid]');
        const pid = btn.dataset.id;
        const form = card?.querySelector('.prop-form')?.value?.trim();
        const pos = card?.querySelector('.prop-pos')?.value?.trim();
        const gloss = card?.querySelector('.prop-gloss')?.value?.trim();
        const added = bridge.approveProposal(cl, parser, pid, { form, pos, gloss });
        if (added && window.SharedLanguageStudioCore?.addWord2VecTexts) {
          window.SharedLanguageStudioCore.addWord2VecTexts(cl, [`${added.form} ${added.gloss}`], { parser, autoTrain: true });
          window.SharedLanguageStudioCore.syncAllSubsystems(cl, parser, scopeKey);
        }
        callbacks.persistParser?.(cl, parser);
        callbacks.onLexiconChanged?.();
        renderAiAgentTab(body, outerContainer, cl, parser, callbacks);
      };
    });

    body.querySelectorAll('.prop-reject').forEach((btn) => {
      btn.onclick = () => {
        bridge.rejectProposal(cl, btn.dataset.id);
        callbacks.onLexiconChanged?.();
        renderAiAgentTab(body, outerContainer, cl, parser, callbacks);
      };
    });

    body.querySelector('#nat-train').onclick = () => {
      const code = body.querySelector('#nat-code').value.trim() || parserCode || 'yua';
      const raw = body.querySelector('#nat-sample').value.trim();
      cl._natLangCode = code;
      if (raw) {
        const [text, gloss = '', translation = ''] = raw.split('||').map((s) => s.trim());
        bridge.trainNaturalLanguageProfile(code, { samples: [{ text, gloss, translation }] });
      }
      renderAiAgentTab(body, outerContainer, cl, parser, callbacks);
    };

    body.querySelector('#nat-run').onclick = async () => {
      const code = body.querySelector('#nat-code').value.trim() || parserCode || 'yua';
      const mode = body.querySelector('#nat-mode').value;
      const prompt = body.querySelector('#nat-prompt').value.trim();
      cl._natLangCode = code;
      if (!prompt) return;
      const natRes = await bridge.generateNaturalLanguageTurn({ langCode: code, prompt, mode, parser });
      lastNatTurnByLang.set(code, natRes);
      renderAiAgentTab(body, outerContainer, cl, parser, callbacks);
    };
  }

  return { renderAiAgentTab };
})();