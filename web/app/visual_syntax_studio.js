// web/app/visual_syntax_studio.js
// Embeddable Top-Level UI Controller for the 7-Formalism Visual Syntax Creator.
// Exposes:
//   - render(container, opts)
//   - openModal(opts)
// Combines:
//   - Formalism Switcher (HPSG, RRG, MP/PSG, CCG, Pregroup, Montague <e,t>, CxG)
//   - Saved SyntaxDocument Switcher, Presets, Undo/Redo, Auto-Layout
//   - VisualSyntaxCanvas + VisualSyntaxInspector
//   - Live LaTeX Preview, Format Selector, Standalone .tex Export & Insert
//   - "Compile & Push to Parser" button (HpsgConstraintCompiler -> Per-Language Parser & AI Guardrails)
// Accepts workspace context:
//   { workspaceType: 'conlang' | 'language' | 'research', scopeKey, targetObject, parser, onConstraintCompiled, onSave, onInsertLatex }

window.VisualSyntaxStudio = (() => {
  const MAX_HISTORY = 40;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getSchema() {
    return window.VisualSyntaxSchema;
  }

  function ensureDocStore(targetObject, parser) {
    if (targetObject && typeof targetObject === 'object') {
      if (!Array.isArray(targetObject.syntaxDocuments)) targetObject.syntaxDocuments = [];
      return targetObject.syntaxDocuments;
    }
    if (parser && typeof parser === 'object') {
      if (!Array.isArray(parser.syntaxDocuments)) parser.syntaxDocuments = [];
      return parser.syntaxDocuments;
    }
    return null;
  }

  function resolveLexicon(targetObject, parser) {
    if (Array.isArray(targetObject?.lexicon) && targetObject.lexicon.length) return targetObject.lexicon;
    if (Array.isArray(parser?.lexicon)) return parser.lexicon;
    return [];
  }

  function resolveDefaultLatexFormat(formalism) {
    return getSchema()?.FORMALISM_META?.[formalism]?.defaultLatex || 'forest';
  }

  function render(container, opts = {}) {
    if (!container) return null;
    const S = getSchema();
    if (!S) {
      container.innerHTML = `<div class="card"><p style="color:var(--muted);">VisualSyntaxSchema is not loaded.</p></div>`;
      return null;
    }

    const workspaceType = opts.workspaceType || 'conlang'; // 'conlang' | 'language' | 'research'
    const scopeKey = opts.scopeKey || opts.parser?.mowlInfluence?.scopeKey || '';
    const targetObject = opts.targetObject || null;
    const parser = opts.parser || null;
    const docList = ensureDocStore(targetObject, parser);
    const lexicon = resolveLexicon(targetObject, parser);

    let initialDoc = opts.initialDoc ? S.deepClone(opts.initialDoc) : null;
    if (!initialDoc && docList && docList.length) {
      initialDoc = S.deepClone(docList[0]);
    }
    if (!initialDoc) {
      initialDoc = S.getPreset(opts.initialFormalism || 'hpsg');
      initialDoc.scopeKey = scopeKey;
      initialDoc.languageCode = opts.languageCode || parser?.languageCode || targetObject?.glottocodeOrIso || targetObject?.parserCode || '';
    }

    const state = {
      doc: initialDoc,
      selectedNodeId: initialDoc.rootId || initialDoc.nodes?.[0]?.id || null,
      selectedEdgeId: null,
      undoStack: [],
      redoStack: [],
      latexFormat: opts.latexFormat || resolveDefaultLatexFormat(initialDoc.formalism),
      latexStandalone: false,
      avmPackage: 'langsci-avm',
      proofPackage: 'ebproof',
      glossPackage: 'expex',
      statusMsg: '',
      statusTone: 'muted', // 'muted' | 'ok' | 'err'
      canvasCtrl: null
    };

    function snapshotForUndo() {
      state.undoStack.push(S.deepClone(state.doc));
      if (state.undoStack.length > MAX_HISTORY) state.undoStack.shift();
      state.redoStack = [];
    }

    function setStatus(msg, tone = 'ok') {
      state.statusMsg = msg;
      state.statusTone = tone;
      const el = container.querySelector('#vss-status');
      if (el) {
        el.textContent = msg;
        el.style.color = tone === 'err' ? '#dc2626' : tone === 'ok' ? '#059669' : 'var(--muted)';
      }
    }

    function compileLatexNow() {
      const exp = window.SyntaxLatexExporter;
      if (!exp) return '% SyntaxLatexExporter is not loaded.';
      return exp.exportLatex(state.doc, {
        format: state.latexFormat,
        standalone: state.latexStandalone,
        avmPackage: state.avmPackage,
        proofPackage: state.proofPackage,
        glossPackage: state.glossPackage,
        includeFusional: true
      });
    }

    function syncLatexBox() {
      const box = container.querySelector('#vss-latex-out');
      if (box) box.value = compileLatexNow();
    }

    function persistCurrentDoc() {
      state.doc.updatedAt = new Date().toISOString();
      state.doc.scopeKey = scopeKey || state.doc.scopeKey;
      if (docList) {
        const idx = docList.findIndex((d) => d.id === state.doc.id);
        const copy = S.deepClone(state.doc);
        if (idx >= 0) docList[idx] = copy;
        else docList.unshift(copy);
      }
      if (parser && Array.isArray(parser.syntaxDocuments) && docList !== parser.syntaxDocuments) {
        const pIdx = parser.syntaxDocuments.findIndex((d) => d.id === state.doc.id);
        const copy = S.deepClone(state.doc);
        if (pIdx >= 0) parser.syntaxDocuments[pIdx] = copy;
        else parser.syntaxDocuments.unshift(copy);
      }
      window.StudioStore?.commit?.();
      opts.onSave?.(S.deepClone(state.doc));
    }

    function renderInspector() {
      const inspHost = container.querySelector('#vss-inspector-host');
      if (!inspHost || !window.VisualSyntaxInspector) return;
      window.VisualSyntaxInspector.render(inspHost, {
        doc: state.doc,
        selectedNodeId: state.selectedNodeId,
        selectedEdgeId: state.selectedEdgeId,
        lexicon,
        parser,
        onDocChange: (_updatedDoc, reason) => {
          if (reason !== 'avm' && reason !== 'node-label' && reason !== 'node-word') {
            snapshotForUndo();
          }
          state.canvasCtrl?.render();
          syncLatexBox();
          persistCurrentDoc();
        },
        onSelectNode: (nid) => {
          state.selectedNodeId = nid;
          state.selectedEdgeId = null;
          state.canvasCtrl?.setSelectedNode(nid);
          renderInspector();
        },
        onSelectEdge: (eid) => {
          state.selectedEdgeId = eid;
          renderInspector();
        },
        onTagHighlight: (tag) => {
          state.canvasCtrl?.setHighlightedTag(tag);
        }
      });
    }

    function mountCanvas() {
      const canvasHost = container.querySelector('#vss-canvas-host');
      if (!canvasHost || !window.VisualSyntaxCanvas) return;
      state.canvasCtrl = window.VisualSyntaxCanvas.mount(canvasHost, {
        doc: state.doc,
        selectedNodeId: state.selectedNodeId,
        onSelectNode: (nid) => {
          state.selectedNodeId = nid;
          state.selectedEdgeId = null;
          renderInspector();
        },
        onSelectEdge: (eid) => {
          state.selectedEdgeId = eid;
          renderInspector();
        },
        onDocChange: (_updatedDoc, _reason) => {
          snapshotForUndo();
          syncLatexBox();
          persistCurrentDoc();
          renderInspector();
        }
      });
    }

    function renderShell() {
      const fMeta = S.FORMALISM_META;
      const savedDocs = docList || [];
      const wsBadge =
        workspaceType === 'conlang'
          ? '🗣️ Conlang Workspace'
          : workspaceType === 'language'
          ? '🌐 Language Workspace'
          : '🧪 Research Workspace';

      container.innerHTML = `
        <div class="vss-root" style="display:flex;flex-direction:column;gap:8px;height:100%;">
          <!-- Top Control Ribbon -->
          <div class="card" style="padding:8px 10px;margin-bottom:0;border-left:4px solid #6366f1;">
            <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
              <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;">
                <span class="pill" style="font-weight:700;">${esc(wsBadge)}</span>
                <input id="vss-title" value="${esc(state.doc.title)}" placeholder="Diagram / Constraint Title" style="min-width:190px;font-weight:700;" />
                <select id="vss-formalism" style="font-weight:700;">
                  ${S.FORMALISMS.map((f) => `<option value="${f}" ${state.doc.formalism === f ? 'selected' : ''}>${esc(fMeta[f].label)}</option>`).join('')}
                </select>
                <button type="button" class="btn ghost" id="vss-load-preset" style="padding:4px 8px;font-size:11.5px;">✨ Load Preset</button>
              </div>
              <div class="row" style="gap:5px;flex-wrap:wrap;">
                <button type="button" class="btn ghost" id="vss-undo" ${state.undoStack.length ? '' : 'disabled'} style="padding:4px 8px;font-size:11.5px;">↩ Undo</button>
                <button type="button" class="btn ghost" id="vss-redo" ${state.redoStack.length ? '' : 'disabled'} style="padding:4px 8px;font-size:11.5px;">↪ Redo</button>
                <button type="button" class="btn secondary" id="vss-save-doc" style="padding:4px 9px;font-size:11.5px;">💾 Save</button>
                ${
                  parser
                    ? `<button type="button" class="btn" id="vss-compile-parser" style="padding:4px 10px;font-size:11.5px;background:#7c3aed;">⚖️ Compile & Push to Parser</button>`
                    : ''
                }
              </div>
            </div>

            <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:11.5px;">
              <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;">
                ${
                  savedDocs.length
                    ? `<select id="vss-saved-sel" style="max-width:220px;font-size:11.5px;">
                         <option value="">Saved Diagrams (${savedDocs.length})...</option>
                         ${savedDocs.map((d) => `<option value="${esc(d.id)}" ${d.id === state.doc.id ? 'selected' : ''}>[${esc(d.formalism.toUpperCase())}] ${esc(d.title)}</option>`).join('')}
                       </select>`
                    : ''
                }
                <button type="button" class="btn ghost" id="vss-new-doc" style="padding:2px 7px;font-size:11px;">+ New Diagram</button>
                ${savedDocs.length ? `<button type="button" class="btn danger" id="vss-del-doc" style="padding:2px 7px;font-size:11px;">Delete</button>` : ''}
                ${scopeKey ? `<span class="mono" style="font-size:10.5px;color:var(--muted);">Scope: ${esc(scopeKey)}</span>` : ''}
              </div>
              <div id="vss-status" style="font-size:11.5px;color:${state.statusTone === 'err' ? '#dc2626' : state.statusTone === 'ok' ? '#059669' : 'var(--muted)'};">
                ${esc(state.statusMsg || 'Ready. Build trees, AVMs, Pregroup cups, Montague <e,t> proofs, or CxG boxes.')}
              </div>
            </div>
          </div>

          <!-- Main Split: Canvas + Inspector -->
          <div style="display:grid;grid-template-columns:1.55fr 1fr;gap:8px;min-height:430px;align-items:stretch;">
            <div id="vss-canvas-host" style="min-height:430px;"></div>
            <div id="vss-inspector-host" style="max-height:62vh;overflow:auto;padding-right:2px;"></div>
          </div>

          <!-- Bottom LaTeX Preview & Export Bar -->
          <div class="card" style="padding:8px 10px;margin-bottom:0;background:#0f172a;color:#e2e8f0;border:1px solid #334155;">
            <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
              <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;">
                <strong style="font-size:12px;">📐 Live LaTeX Output:</strong>
                <select id="vss-tex-fmt" style="font-size:11.5px;background:#1e293b;color:#f8fafc;border-color:#475569;">
                  <option value="forest" ${state.latexFormat === 'forest' ? 'selected' : ''}>forest (MP / RRG / HPSG Tree + TikZ)</option>
                  <option value="hpsg-avm" ${state.latexFormat === 'hpsg-avm' ? 'selected' : ''}>HPSG AVM (langsci-avm / avm / array)</option>
                  <option value="ccg" ${state.latexFormat === 'ccg' ? 'selected' : ''}>CCG Proof (ebproof / bussproofs)</option>
                  <option value="pregroup" ${state.latexFormat === 'pregroup' ? 'selected' : ''}>Pregroup Contraction (TikZ)</option>
                  <option value="montague" ${state.latexFormat === 'montague' ? 'selected' : ''}>Montague <e,t> Proof (ebproof)</option>
                  <option value="cxg" ${state.latexFormat === 'cxg' ? 'selected' : ''}>CxG Boxes (tcolorbox)</option>
                  <option value="interlinear" ${state.latexFormat === 'interlinear' ? 'selected' : ''}>Fusional Interlinear (expex / gb4e)</option>
                </select>
                <label style="font-size:11px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
                  <input type="checkbox" id="vss-tex-standalone" ${state.latexStandalone ? 'checked' : ''} /> Standalone .tex
                </label>
              </div>
              <div class="row" style="gap:5px;flex-wrap:wrap;">
                <button type="button" class="btn ghost" id="vss-copy-tex" style="padding:3px 8px;font-size:11px;color:#e2e8f0;border-color:#475569;">📋 Copy LaTeX</button>
                <button type="button" class="btn ghost" id="vss-dl-tex" style="padding:3px 8px;font-size:11px;color:#e2e8f0;border-color:#475569;">⬇ Download .tex</button>
                ${
                  opts.onInsertLatex
                    ? `<button type="button" class="btn" id="vss-insert-tex" style="padding:3px 9px;font-size:11px;">➕ Insert into Document</button>`
                    : ''
                }
              </div>
            </div>
            <textarea id="vss-latex-out" class="mono" rows="5" style="width:100%;background:#1e293b;color:#a7f3d0;border:1px solid #475569;font-size:11.5px;border-radius:4px;padding:6px 8px;"></textarea>
          </div>
        </div>
      `;

      wireShellEvents();
      mountCanvas();
      renderInspector();
      syncLatexBox();
    }

    function wireShellEvents() {
      container.querySelector('#vss-title').oninput = (e) => {
        state.doc.title = e.target.value;
        persistCurrentDoc();
      };

      container.querySelector('#vss-formalism').onchange = (e) => {
        const nextForm = e.target.value;
        snapshotForUndo();
        state.doc.formalism = nextForm;
        state.latexFormat = resolveDefaultLatexFormat(nextForm);
        for (const n of state.doc.nodes || []) n.pos = null;
        persistCurrentDoc();
        renderShell();
      };

      container.querySelector('#vss-load-preset').onclick = () => {
        snapshotForUndo();
        const fresh = S.getPreset(state.doc.formalism);
        fresh.scopeKey = scopeKey;
        fresh.languageCode = state.doc.languageCode;
        state.doc = fresh;
        state.selectedNodeId = fresh.rootId || fresh.nodes?.[0]?.id || null;
        state.selectedEdgeId = null;
        state.latexFormat = resolveDefaultLatexFormat(fresh.formalism);
        persistCurrentDoc();
        setStatus(`Loaded ${fresh.formalism.toUpperCase()} starter preset.`, 'ok');
        renderShell();
      };

      container.querySelector('#vss-undo').onclick = () => {
        if (!state.undoStack.length) return;
        state.redoStack.push(S.deepClone(state.doc));
        state.doc = state.undoStack.pop();
        state.selectedNodeId = state.doc.rootId || state.doc.nodes?.[0]?.id || null;
        persistCurrentDoc();
        renderShell();
      };

      container.querySelector('#vss-redo').onclick = () => {
        if (!state.redoStack.length) return;
        state.undoStack.push(S.deepClone(state.doc));
        state.doc = state.redoStack.pop();
        state.selectedNodeId = state.doc.rootId || state.doc.nodes?.[0]?.id || null;
        persistCurrentDoc();
        renderShell();
      };

      container.querySelector('#vss-save-doc').onclick = () => {
        const check = S.validateDocument(state.doc);
        if (!check.valid) {
          setStatus(`Validation error: ${check.errors[0]}`, 'err');
          return;
        }
        persistCurrentDoc();
        window.StudioStore?.saveNow?.();
        setStatus(`Saved "${state.doc.title}".`, 'ok');
        renderShell();
      };

      const savedSel = container.querySelector('#vss-saved-sel');
      if (savedSel) {
        savedSel.onchange = () => {
          const picked = (docList || []).find((d) => d.id === savedSel.value);
          if (!picked) return;
          snapshotForUndo();
          state.doc = S.deepClone(picked);
          state.selectedNodeId = state.doc.rootId || state.doc.nodes?.[0]?.id || null;
          state.selectedEdgeId = null;
          state.latexFormat = resolveDefaultLatexFormat(state.doc.formalism);
          renderShell();
        };
      }

      container.querySelector('#vss-new-doc').onclick = () => {
        snapshotForUndo();
        const fresh = S.getPreset(state.doc.formalism);
        fresh.id = S.nextId('sdoc');
        fresh.scopeKey = scopeKey;
        state.doc = fresh;
        state.selectedNodeId = fresh.rootId || fresh.nodes?.[0]?.id || null;
        state.selectedEdgeId = null;
        persistCurrentDoc();
        setStatus('Created new syntax diagram.', 'ok');
        renderShell();
      };

      const delDocBtn = container.querySelector('#vss-del-doc');
      if (delDocBtn && docList) {
        delDocBtn.onclick = () => {
          const idx = docList.findIndex((d) => d.id === state.doc.id);
          if (idx >= 0) docList.splice(idx, 1);
          state.doc = docList[0] ? S.deepClone(docList[0]) : S.getPreset('hpsg');
          state.selectedNodeId = state.doc.rootId || state.doc.nodes?.[0]?.id || null;
          window.StudioStore?.saveNow?.();
          setStatus('Deleted syntax diagram.', 'muted');
          renderShell();
        };
      }

      const compileBtn = container.querySelector('#vss-compile-parser');
      if (compileBtn && parser) {
        compileBtn.onclick = () => {
          const compiler = window.HpsgConstraintCompiler;
          if (!compiler) {
            setStatus('HpsgConstraintCompiler is not loaded.', 'err');
            return;
          }
          state.doc.constraintMeta.isConstraint = true;
          const compiled = compiler.applyCompiledToParser(parser, state.doc);
          persistCurrentDoc();
          if (window.SharedLanguageStudioCore?.syncAllSubsystems && targetObject) {
            window.SharedLanguageStudioCore.syncAllSubsystems(targetObject, parser, scopeKey);
          }
          window.StudioStore?.saveNow?.();
          const totalAdded =
            (compiled?.grammatical?.length || 0) +
            (compiled?.phonotactics?.length || 0) +
            (compiled?.infoStructure?.length || 0);
          setStatus(`Compiled ${totalAdded} ${compiled?.domain || 'grammar'} guardrail(s) into parser (${parser.name || scopeKey}).`, 'ok');
          opts.onConstraintCompiled?.(compiled, state.doc, parser);
        };
      }

      container.querySelector('#vss-tex-fmt').onchange = (e) => {
        state.latexFormat = e.target.value;
        syncLatexBox();
      };
      container.querySelector('#vss-tex-standalone').onchange = (e) => {
        state.latexStandalone = e.target.checked;
        syncLatexBox();
      };
      container.querySelector('#vss-copy-tex').onclick = () => {
        const val = container.querySelector('#vss-latex-out')?.value || '';
        navigator.clipboard?.writeText(val);
        setStatus('Copied LaTeX to clipboard.', 'ok');
      };
      container.querySelector('#vss-dl-tex').onclick = () => {
        const val = container.querySelector('#vss-latex-out')?.value || '';
        const fname = `${String(state.doc.title || 'syntax_diagram').replace(/[^a-zA-Z0-9_-]+/g, '_')}.tex`;
        if (window.typologyDesktop?.exportFile) {
          window.typologyDesktop.exportFile({ defaultName: fname, content: val, isBase64: false });
        } else {
          const blob = new Blob([val], { type: 'text/plain;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = fname;
          a.click();
        }
        setStatus(`Exported ${fname}.`, 'ok');
      };
      const insBtn = container.querySelector('#vss-insert-tex');
      if (insBtn) {
        insBtn.onclick = () => {
          const val = container.querySelector('#vss-latex-out')?.value || '';
          opts.onInsertLatex?.(val, S.deepClone(state.doc));
        };
      }
    }

    renderShell();

    return {
      getDoc: () => S.deepClone(state.doc),
      setDoc: (nextDoc) => {
        snapshotForUndo();
        state.doc = S.deepClone(nextDoc);
        state.selectedNodeId = state.doc.rootId || state.doc.nodes?.[0]?.id || null;
        state.latexFormat = resolveDefaultLatexFormat(state.doc.formalism);
        renderShell();
      },
      destroy: () => {
        state.canvasCtrl?.destroy();
      }
    };
  }

  function openModal(opts = {}) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:1440px;width:96vw;height:94vh;display:flex;flex-direction:column;">
        <div id="topbar" style="background:#0f172a;color:#fff;display:flex;justify-content:space-between;align-items:center;padding:8px 14px;">
          <strong>🌳 Visual Syntax Creator (HPSG • RRG • MP/PSG • CCG • Pregroup • Montague <e,t> • CxG)</strong>
          <button type="button" class="btn danger" id="vss-modal-close" style="padding:4px 10px;">Close</button>
        </div>
        <div id="vss-modal-body" style="flex:1;overflow:auto;padding:10px;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const ctrl = render(modal.querySelector('#vss-modal-body'), {
      ...opts,
      onInsertLatex: opts.onInsertLatex
        ? (tex, doc) => {
            opts.onInsertLatex(tex, doc);
            ctrl?.destroy();
            modal.remove();
          }
        : null
    });

    modal.querySelector('#vss-modal-close').onclick = () => {
      ctrl?.destroy();
      modal.remove();
    };
    return ctrl;
  }

  return {
    render,
    openModal
  };
})();