// web/app/mowl_trainer_ui.js
// Step 7 of the mOWL-style Ontological Corpus Parser pipeline.
// Reusable UI panel to configure random-walk & SGNS embedding parameters,
// train the mOWL model (incorporating optional Word2Vec text lines), inspect nearest
// ontological neighbors, test live ontological sentence parsing, and export .ttl / LaTeX / Python.

window.MowlTrainerUI = (() => {
  const uiStateMap = new Map();

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getUiState(scopeKey, initialSentence = '') {
    if (!uiStateMap.has(scopeKey)) {
      uiStateMap.set(scopeKey, {
        testSentence: initialSentence || '',
        lastParse: null,
        neighborQuery: '',
        neighborFilter: 'class',
        lastNeighbors: [],
        lastStatus: '',
        activeOutputView: 'table'
      });
    }
    return uiStateMap.get(scopeKey);
  }

  function renderTrainerAndTester(container, scopeKey, options = {}) {
    if (!container) return;

    const storeApi = window.MowlCorpusStore;
    const trainerApi = window.MowlEmbeddingTrainer;
    const semApi = window.MowlSemanticParser;

    if (!storeApi || !trainerApi || !semApi) {
      container.innerHTML = `<div class="card"><p style="color:var(--muted);">mOWL core modules (MowlCorpusStore, MowlEmbeddingTrainer, or MowlSemanticParser) are not loaded on <code>window</code>.</p></div>`;
      return;
    }

    const corpus = storeApi.getCorpus(scopeKey, { label: options.label || scopeKey });
    const cfg = corpus.config || {};
    const state = getUiState(scopeKey, options.initialSentence || corpus.sentences?.[0]?.text || '');
    const model = trainerApi.getModel(scopeKey);
    const stats = model?.stats || corpus.lastTrainStats || null;

    const storeOnts = window.StudioStore?.get?.()?.ontologies || [];
    const symbolOptions = model ? [...model.classSymbols.slice(0, 60), ...model.relationSymbols.slice(0, 30)] : [];

    container.innerHTML = `
      <div class="card" style="border-left:4px solid #0284c7;">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <div>
            <h3 style="margin:0;">⚡ mOWL Random-Walk & Embedding Trainer</h3>
            <div style="font-size:11.5px;color:var(--muted);">
              Scope: <span class="mono">${escapeHtml(scopeKey)}</span> • Projected OWL graph walks + ${corpus.sentences.length} manual parses + ${corpus.lexicalBindings.length} bindings.
            </div>
          </div>
          <div class="row" style="gap:6px;">
            <span class="pill">${model ? `Trained (${model.stats.vocabSize} symbols)` : 'Not Trained Yet'}</span>
            <button type="button" class="btn" id="mt-train-btn">⚡ Project, Walk & Train mOWL</button>
          </div>
        </div>

        <div class="row" style="gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <label style="font-size:11.5px;">Upper Ontology:
            <select id="mt-ont-filter">
              <option value="ALL" ${(cfg.ontFilter || 'ALL') === 'ALL' ? 'selected' : ''}>All (BFO/CCO/DUL/DLP)</option>
              <option value="BFO 2020" ${cfg.ontFilter === 'BFO 2020' ? 'selected' : ''}>BFO 2020</option>
              <option value="CCO" ${cfg.ontFilter === 'CCO' ? 'selected' : ''}>CCO</option>
              <option value="DUL" ${cfg.ontFilter === 'DUL' ? 'selected' : ''}>DUL</option>
              <option value="DLP" ${cfg.ontFilter === 'DLP' ? 'selected' : ''}>DLP</option>
            </select>
          </label>
          <label style="font-size:11.5px;">Custom .ttl:
            <select id="mt-only-ont">
              <option value="">All Workspace Ontologies</option>
              ${storeOnts.map((o) => `<option value="${escapeHtml(o.id)}" ${cfg.onlyOntologyId === o.id ? 'selected' : ''}>${escapeHtml(o.name)}</option>`).join('')}
            </select>
          </label>
          <label style="font-size:11.5px;">Walks/Node:
            <input id="mt-num-walks" type="number" min="2" max="60" value="${cfg.numWalks ?? 15}" style="width:58px;" />
          </label>
          <label style="font-size:11.5px;">Walk Len:
            <input id="mt-walk-len" type="number" min="3" max="30" value="${cfg.walkLength ?? 10}" style="width:54px;" />
          </label>
          <label style="font-size:11.5px;">Dim:
            <select id="mt-dim">
              ${[16, 32, 64].map((d) => `<option value="${d}" ${Number(cfg.dim ?? 32) === d ? 'selected' : ''}>${d}d</option>`).join('')}
            </select>
          </label>
          <label style="font-size:11.5px;">Epochs:
            <input id="mt-epochs" type="number" min="1" max="20" value="${cfg.epochs ?? 6}" style="width:50px;" />
          </label>
          <label style="font-size:11.5px;">Manual Wt:
            <input id="mt-man-wt" type="number" min="1" max="10" value="${cfg.manualWeight ?? 3}" style="width:50px;" />
          </label>
          <label style="font-size:11.5px;cursor:pointer;">
            <input type="checkbox" id="mt-inc-ann" ${cfg.includeAnnotations !== false ? 'checked' : ''} /> Include Labels/Comments
          </label>
        </div>

        <div id="mt-status" style="font-size:11.5px;color:var(--muted);">
          ${
            state.lastStatus
              ? escapeHtml(state.lastStatus)
              : stats
              ? `Last run (${escapeHtml(scopeKey)}): ${stats.graphNodes ?? '?'} nodes, ${stats.graphEdges ?? '?'} edges, ${stats.walkCount ?? stats.walkSequences ?? '?'} walks, ${stats.vocabSize ?? '?'} symbols (${stats.durationMs ?? 0}ms).`
              : 'Configure walk parameters above and click "Project, Walk & Train mOWL".'
          }
        </div>
      </div>

      <div class="card" style="border-left:4px solid #10b981;">
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <h3 style="margin:0;">🧠 Live Ontological Sentence Parser</h3>
          <div class="row" style="gap:5px;">
            <button type="button" class="btn ${state.activeOutputView === 'table' ? '' : 'ghost'}" data-mtview="table" style="padding:3px 8px;font-size:11px;">Table</button>
            <button type="button" class="btn ${state.activeOutputView === 'turtle' ? '' : 'ghost'}" data-mtview="turtle" style="padding:3px 8px;font-size:11px;">.ttl Triples</button>
            <button type="button" class="btn ${state.activeOutputView === 'latex' ? '' : 'ghost'}" data-mtview="latex" style="padding:3px 8px;font-size:11px;">LaTeX Gloss</button>
            <button type="button" class="btn ${state.activeOutputView === 'python' ? '' : 'ghost'}" data-mtview="python" style="padding:3px 8px;font-size:11px;">Python mOWL</button>
          </div>
        </div>

        <div class="row" style="margin-bottom:10px;gap:6px;">
          <input id="mt-test-sent" value="${escapeHtml(state.testSentence)}" placeholder="Enter a sentence to parse grammatically + ontologically..." style="flex:1;" />
          <button type="button" class="btn" id="mt-parse-btn">🔎 Parse Ontologically</button>
        </div>

        <div id="mt-parse-host">
          ${renderParseOutput(state, scopeKey, options)}
        </div>
      </div>

      <div class="card" style="border-left:4px solid #f59e0b;padding:10px 12px;">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;">
          <strong style="font-size:12.5px;">🧭 Embedding Neighborhood Inspector</strong>
          <span style="font-size:11px;color:var(--muted);">Inspect cosine similarity in ${escapeHtml(scopeKey)}</span>
        </div>
        <div class="row" style="gap:6px;margin-bottom:8px;">
          <input id="mt-nn-query" list="mt-nn-datalist" value="${escapeHtml(state.neighborQuery)}" placeholder="Symbol or token (e.g., bfo:BFO_0000015, river)" style="flex:1;" />
          <datalist id="mt-nn-datalist">
            ${symbolOptions.map((s) => `<option value="${escapeHtml(s)}"></option>`).join('')}
          </datalist>
          <select id="mt-nn-filter" style="font-size:11.5px;">
            <option value="class" ${state.neighborFilter === 'class' ? 'selected' : ''}>Classes Only</option>
            <option value="relation" ${state.neighborFilter === 'relation' ? 'selected' : ''}>Relations Only</option>
            <option value="token" ${state.neighborFilter === 'token' ? 'selected' : ''}>Lexical Tokens Only</option>
            <option value="" ${state.neighborFilter === '' ? 'selected' : ''}>All Symbols</option>
          </select>
          <button type="button" class="btn secondary" id="mt-nn-run">Find Neighbors</button>
        </div>
        <div id="mt-nn-results">
          ${
            state.lastNeighbors.length
              ? `<div class="row" style="gap:5px;flex-wrap:wrap;">
                  ${state.lastNeighbors
                    .map((n) => `<span class="pill mono">${escapeHtml(n.symbol)} (${n.score})</span>`)
                    .join('')}
                </div>`
              : `<div style="font-size:11.5px;color:var(--muted);">${model ? 'Enter any ontology class or lexical token to view nearest neighbors.' : 'Train the model first to inspect embeddings.'}</div>`
          }
        </div>
      </div>
    `;

    const syncConfigFromDom = (immediate = false) => {
      storeApi.updateConfig(
        scopeKey,
        {
          ontFilter: container.querySelector('#mt-ont-filter').value,
          onlyOntologyId: container.querySelector('#mt-only-ont').value || null,
          numWalks: Number(container.querySelector('#mt-num-walks').value) || 15,
          walkLength: Number(container.querySelector('#mt-walk-len').value) || 10,
          dim: Number(container.querySelector('#mt-dim').value) || 32,
          epochs: Number(container.querySelector('#mt-epochs').value) || 6,
          manualWeight: Number(container.querySelector('#mt-man-wt').value) || 3,
          includeAnnotations: container.querySelector('#mt-inc-ann').checked
        },
        immediate
      );
    };

    ['#mt-ont-filter', '#mt-only-ont', '#mt-num-walks', '#mt-walk-len', '#mt-dim', '#mt-epochs', '#mt-man-wt', '#mt-inc-ann'].forEach(
      (sel) => {
        const el = container.querySelector(sel);
        if (el) el.onchange = () => syncConfigFromDom(false);
      }
    );

    container.querySelector('#mt-train-btn').onclick = () => {
      syncConfigFromDom(true);
      const extraTextLines = Array.isArray(options.extraTextLines) ? options.extraTextLines : [];
      const res = semApi.runFullTrainingPipeline(scopeKey, null, { extraTextLines });
      if (res.ok) {
        state.lastStatus = `✅ Trained in ${res.stats.durationMs}ms — ${res.stats.graphNodes} nodes, ${res.stats.walkCount} walks, ${res.stats.manualCount} manual items, ${res.stats.vocabSize} symbols.`;
        options.onModelTrained?.(res);
      } else {
        state.lastStatus = `⚠️ ${res.error || 'Training failed.'}`;
      }
      renderTrainerAndTester(container, scopeKey, options);
    };

    container.querySelectorAll('[data-mtview]').forEach((btn) => {
      btn.onclick = () => {
        state.activeOutputView = btn.dataset.mtview;
        renderTrainerAndTester(container, scopeKey, options);
      };
    });

    const sentInp = container.querySelector('#mt-test-sent');
    sentInp.oninput = (e) => { state.testSentence = e.target.value; };

    container.querySelector('#mt-parse-btn').onclick = () => {
      const txt = sentInp.value.trim();
      if (!txt) return;
      state.testSentence = txt;
      const gramParse = typeof options.grammaticalParseFn === 'function' ? options.grammaticalParseFn(txt) : null;
      state.lastParse = semApi.parseSentenceOntologically(scopeKey, txt, gramParse, null, { autoTrain: true });
      renderTrainerAndTester(container, scopeKey, options);
    };

    const sendOntBtn = container.querySelector('#mt-send-ont');
    if (sendOntBtn && state.lastParse?.turtlePreview) {
      sendOntBtn.onclick = () => {
        if (typeof options.onSendToOntology === 'function') {
          options.onSendToOntology(state.lastParse.turtlePreview);
        } else if (window.StudioOnto?.ingestTurtleIntoActiveGraph) {
          window.StudioOnto.ingestTurtleIntoActiveGraph(state.lastParse.turtlePreview);
        }
        state.lastStatus = '✅ Pushed ontological sentence triples into active Ontology Reasoner graph.';
        renderTrainerAndTester(container, scopeKey, options);
      };
    }

    const copyOutBtn = container.querySelector('#mt-copy-out');
    if (copyOutBtn) {
      copyOutBtn.onclick = () => {
        const pre = container.querySelector('#mt-code-box');
        if (pre) navigator.clipboard?.writeText(pre.value || pre.textContent || '');
      };
    }

    const sendLatexBtn = container.querySelector('#mt-send-latex');
    if (sendLatexBtn && state.lastParse?.latexPreview) {
      sendLatexBtn.onclick = () => options.onSendToLatex?.(state.lastParse.latexPreview);
    }

    const sendPyBtn = container.querySelector('#mt-send-py');
    if (sendPyBtn) {
      sendPyBtn.onclick = () => {
        const pyCode = trainerApi.exportPythonMowlScript(scopeKey);
        options.onExportPythonScript?.(pyCode);
      };
    }

    const nnInp = container.querySelector('#mt-nn-query');
    const nnSel = container.querySelector('#mt-nn-filter');
    nnInp.oninput = (e) => { state.neighborQuery = e.target.value; };
    nnSel.onchange = (e) => { state.neighborFilter = e.target.value; };
    container.querySelector('#mt-nn-run').onclick = () => {
      const q = nnInp.value.trim();
      if (!q) return;
      state.neighborQuery = q;
      state.neighborFilter = nnSel.value;
      state.lastNeighbors = trainerApi.getNearestNeighbors(scopeKey, q, 10, state.neighborFilter || null);
      renderTrainerAndTester(container, scopeKey, options);
    };
  }

  function renderParseOutput(state, scopeKey, options) {
    const view = state.activeOutputView || 'table';

    if (view === 'python') {
      const py = window.MowlEmbeddingTrainer?.exportPythonMowlScript?.(scopeKey) || '';
      return `
        <div class="row" style="justify-content:flex-end;gap:6px;margin-bottom:6px;">
          <button type="button" class="btn ghost" id="mt-copy-out" style="padding:3px 8px;font-size:11px;">Copy Python</button>
          ${typeof options.onExportPythonScript === 'function' ? `<button type="button" class="btn secondary" id="mt-send-py" style="padding:3px 8px;font-size:11px;">📓 Send to Project Notebook</button>` : ''}
        </div>
        <textarea id="mt-code-box" class="mono" rows="11" style="width:100%;background:#0b1324;color:#a7f3d0;">${escapeHtml(py)}</textarea>
      `;
    }

    const res = state.lastParse;
    if (!res) {
      return `<p style="font-size:12px;color:var(--muted);margin:0;">Enter a sentence above and click <strong>Parse Ontologically</strong> to attach OWL classes and inter-entity relations.</p>`;
    }

    if (view === 'turtle') {
      return `
        <div class="row" style="justify-content:flex-end;gap:6px;margin-bottom:6px;">
          <button type="button" class="btn ghost" id="mt-copy-out" style="padding:3px 8px;font-size:11px;">Copy .ttl</button>
          <button type="button" class="btn secondary" id="mt-send-ont" style="padding:3px 8px;font-size:11px;">🧠 Load Triples into Ontology Reasoner</button>
        </div>
        <textarea id="mt-code-box" class="mono" rows="10" style="width:100%;background:#0b1324;color:#e2e8f0;">${escapeHtml(res.turtlePreview || '')}</textarea>
      `;
    }

    if (view === 'latex') {
      return `
        <div class="row" style="justify-content:flex-end;gap:6px;margin-bottom:6px;">
          <button type="button" class="btn ghost" id="mt-copy-out" style="padding:3px 8px;font-size:11px;">Copy LaTeX</button>
          ${typeof options.onSendToLatex === 'function' ? `<button type="button" class="btn secondary" id="mt-send-latex" style="padding:3px 8px;font-size:11px;">📝 Insert into Document</button>` : ''}
        </div>
        <textarea id="mt-code-box" class="mono" rows="9" style="width:100%;background:#0b1324;color:#bae6fd;">${escapeHtml(res.latexPreview || '')}</textarea>
      `;
    }

    const wordTokens = (res.tokens || []).filter((t) => !t.isPunct);
    return `
      <div style="overflow:auto;margin-bottom:8px;">
        <table>
          <thead>
            <tr>
              <th>Token</th>
              <th>POS / RRG</th>
              <th>Gloss</th>
              <th>OWL Class</th>
              <th>Conf.</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            ${wordTokens
              .map(
                (t) => `
                <tr>
                  <td><strong>${escapeHtml(t.surface)}</strong></td>
                  <td class="mono" style="font-size:11px;">${escapeHtml(t.pos)} / ${escapeHtml(t.syntacticNode)}</td>
                  <td class="mono" style="font-size:11px;">${escapeHtml(t.gloss)}</td>
                  <td class="mono"><span class="pill">${escapeHtml(t.ontoClass || '—')}</span></td>
                  <td class="mono">${t.ontoConfidence}</td>
                  <td style="font-size:11px;color:var(--muted);">${escapeHtml(t.ontoSource)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
      <div style="font-size:12px;">
        <strong>Inferred Ontological Relations (${(res.relations || []).length}):</strong>
        ${
          (res.relations || []).length
            ? `<div style="margin-top:4px;">
                ${res.relations
                  .map(
                    (r) =>
                      `<div class="mono" style="font-size:11.5px;padding:3px 6px;border-left:3px solid #10b981;margin-bottom:4px;background:var(--table-bg);">
                        <strong>${escapeHtml(r.sourceSurface)}</strong> (${escapeHtml(r.sourceClass)})
                        —[<em>${escapeHtml(r.relation)}</em>]→
                        <strong>${escapeHtml(r.targetSurface)}</strong> (${escapeHtml(r.targetClass)})
                        <span style="color:var(--muted);font-size:10.5px;">[${escapeHtml(r.source)}, ${r.confidence}]</span>
                      </div>`
                  )
                  .join('')}
              </div>`
            : `<span style="color:var(--muted);"> None inferred yet. Add manual relation patterns or ontology properties.</span>`
        }
      </div>
    `;
  }

  return {
    renderTrainerAndTester
  };
})();