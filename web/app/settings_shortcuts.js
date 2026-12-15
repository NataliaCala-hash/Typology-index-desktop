// web/app/settings_shortcuts.js
window.SettingsAndShortcuts = (() => {
  const DEFAULT_SHORTCUTS = [
    { id: 'sc-palette', action: 'Open Settings & LaTeX Command Key', keys: 'Ctrl+Shift+L', category: 'App Navigation' },
    { id: 'sc-gl', action: 'Insert Interlinear Gloss Block', keys: 'Alt+G', category: 'Linguistics' },
    { id: 'sc-ipa', action: 'Insert IPA Wrapper (\\textipa{})', keys: 'Alt+I', category: 'Phonology' },
    { id: 'sc-sub', action: 'Insert OWL SubClassOf (\\sqsubseteq)', keys: 'Alt+S', category: 'Ontology / Logic' },
    { id: 'sc-forall', action: 'Insert Universal Quantifier (\\forall)', keys: 'Alt+A', category: 'Ontology / Logic' },
    { id: 'sc-exists', action: 'Insert Existential Quantifier (\\exists)', keys: 'Alt+E', category: 'Ontology / Logic' },
    { id: 'sc-obv', action: 'Insert Obviative Gloss (\\textsc{obv})', keys: 'Alt+O', category: 'Conlang / Typology' },
    { id: 'sc-log', action: 'Insert Logophoric Gloss (\\textsc{log})', keys: 'Alt+L', category: 'Conlang / Typology' }
  ];

  const DEFAULT_SYMBOL_SETS = [
    { id: 'sym-1', set: 'IPA Consonants', trigger: 'sh', symbol: 'ʃ', latex: '\\textipa{S}' },
    { id: 'sym-2', set: 'IPA Consonants', trigger: 'zh', symbol: 'ʒ', latex: '\\textipa{Z}' },
    { id: 'sym-3', set: 'IPA Consonants', trigger: 'ng', symbol: 'ŋ', latex: '\\textipa{N}' },
    { id: 'sym-4', set: 'IPA Consonants', trigger: '?', symbol: 'ʔ', latex: '\\textipa{P}' },
    { id: 'sym-5', set: 'IPA Vowels', trigger: 'schwa', symbol: 'ə', latex: '\\textipa{@}' },
    { id: 'sym-6', set: 'IPA Vowels', trigger: 'eh', symbol: 'ɛ', latex: '\\textipa{E}' },
    { id: 'sym-7', set: 'IPA Vowels', trigger: 'oh', symbol: 'ɔ', latex: '\\textipa{O}' },
    { id: 'sym-8', set: 'Ontology & Logic', trigger: 'sub=', symbol: '⊑', latex: '\\sqsubseteq' },
    { id: 'sym-9', set: 'Ontology & Logic', trigger: 'equiv=', symbol: '≡', latex: '\\equiv' },
    { id: 'sym-10', set: 'Ontology & Logic', trigger: '->', symbol: '→', latex: '\\rightarrow' }
  ];

  const LATEX_COMMAND_KEY = [
    // Linguistics & Interlinear Glossing
    { category: 'Linguistics & Interlinear Glossing', command: '\\ex ... \\xe', syntax: '\\ex <example> \\xe', usage: 'Creates a numbered linguistic example block (expex).' },
    { category: 'Linguistics & Interlinear Glossing', command: '\\begingl ... \\endgl', syntax: '\\begingl \\gla <obj> // \\glb <gloss> // \\glft `<trans>\' // \\endgl', usage: 'Aligns morpheme-by-morpheme interlinear glosses.' },
    { category: 'Linguistics & Interlinear Glossing', command: '\\textsc{...}', syntax: '\\textsc{erg}, \\textsc{abs}, \\textsc{obv}, \\textsc{log}', usage: 'Formats Leipzig grammatical category abbreviations in small caps.' },
    { category: 'Linguistics & Interlinear Glossing', command: '\\Tree', syntax: '\\Tree [.CP [.DP ] [.TP ] ]', usage: 'Renders syntactic constituent trees (qtree).' },
    { category: 'Linguistics & Interlinear Glossing', command: '\\begin{forest}', syntax: '\\begin{forest} [CP [DP] [TP]] \\end{forest}', usage: 'Renders advanced syntactic trees with movement arrows.' },

    // IPA & Phonology
    { category: 'IPA & Phonology (tipa)', command: '\\textipa{...}', syntax: '\\textipa{[t\\super h a\\textlengthmark]}', usage: 'Renders International Phonetic Alphabet symbols.' },
    { category: 'IPA & Phonology (tipa)', command: '\\super{...} / \\sub{...}', syntax: 't\\super{h}, C\\sub{1}', usage: 'Superscript aspiration/secondary articulation or phonological index.' },
    { category: 'IPA & Phonology (tipa)', command: '\\textsyllabic{...}', syntax: '\\textsyllabic{n}', usage: 'Places syllabic vertical stroke under a consonant.' },
    { category: 'IPA & Phonology (tipa)', command: '\\textdoublebarpipe', syntax: '\\textdoublebarpipe', usage: 'Lateral click / prosodic boundary symbol.' },

    // Ontology, Description Logic & Set Theory
    { category: 'Ontology & Description Logic', command: '\\sqsubseteq / \\sqsupseteq', syntax: 'A \\sqsubseteq B', usage: 'OWL class subsumption (rdfs:subClassOf).' },
    { category: 'Ontology & Description Logic', command: '\\sqcap / \\sqcup', syntax: 'A \\sqcap B', usage: 'OWL class intersection (owl:intersectionOf) and union.' },
    { category: 'Ontology & Description Logic', command: '\\equiv', syntax: 'A \\equiv B', usage: 'OWL equivalent class or property axiom.' },
    { category: 'Ontology & Description Logic', command: '\\forall / \\exists', syntax: '\\exists R.C', usage: 'Universal (owl:allValuesFrom) and existential (owl:someValuesFrom) restrictions.' },
    { category: 'Ontology & Description Logic', command: '\\rightarrow / \\leftrightarrow', syntax: 'P(x) \\rightarrow Q(x)', usage: 'Material implication and biconditional.' },

    // Document Structure & Formatting
    { category: 'Document Structure', command: '\\section{...}', syntax: '\\section{Title}', usage: 'Starts a numbered top-level document section.' },
    { category: 'Document Structure', command: '\\subsection{...}', syntax: '\\subsection{Subtitle}', usage: 'Starts a numbered subsection.' },
    { category: 'Document Structure', command: '\\textbf{...} / \\textit{...}', syntax: '\\textbf{bold}, \\textit{italic}', usage: 'Bold or italic inline emphasis.' },
    { category: 'Document Structure', command: '\\begin{tabular}', syntax: '\\begin{tabular}{ll} A & B \\\\ \\end{tabular}', usage: 'Creates an aligned multi-column table.' },
    { category: 'Document Structure', command: '\\cite{...} / \\parencite{...}', syntax: '\\parencite{Author2026}', usage: 'Inserts a bibliography citation from saved papers.' },

    // Presentation Slides (Beamer)
    { category: 'Presentations (Beamer)', command: '\\begin{frame}', syntax: '\\begin{frame}{Slide Title} ... \\end{frame}', usage: 'Defines a single presentation slide.' },
    { category: 'Presentations (Beamer)', command: '\\begin{block}', syntax: '\\begin{block}{Header} ... \\end{block}', usage: 'Creates a shaded callout box on a slide.' },
    { category: 'Presentations (Beamer)', command: '\\pause', syntax: 'Item 1 \\pause Item 2', usage: 'Reveals slide content incrementally on click.' },
    { category: 'Presentations (Beamer)', command: '\\begin{columns}', syntax: '\\begin{columns} \\column{0.5\\textwidth} ... \\end{columns}', usage: 'Splits a presentation slide into side-by-side columns.' }
  ];

  function ensureConfig() {
    const state = window.TypologyStore.get();
    if (!state.settings) state.settings = {};
    if (!Array.isArray(state.settings.shortcuts) || !state.settings.shortcuts.length) {
      state.settings.shortcuts = JSON.parse(JSON.stringify(DEFAULT_SHORTCUTS));
    }
    if (!Array.isArray(state.settings.symbolSets) || !state.settings.symbolSets.length) {
      state.settings.symbolSets = JSON.parse(JSON.stringify(DEFAULT_SYMBOL_SETS));
    }
    if (!Array.isArray(state.settings.customLatexCommands)) {
      state.settings.customLatexCommands = [];
    }
    return state.settings;
  }

  function getAllLatexCommands() {
    const cfg = ensureConfig();
    return [...LATEX_COMMAND_KEY, ...cfg.customLatexCommands];
  }

  function injectGearButton() {
    if (document.getElementById('v2-settings-gear-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'v2-settings-gear-btn';
    btn.title = 'Settings: Configurable Shortcuts & LaTeX Command Key';
    btn.innerHTML = '⚙ Settings';
    btn.style.cssText = `
      position: fixed;
      top: 10px;
      right: 16px;
      z-index: 9500;
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    `;
    btn.addEventListener('click', () => openSettingsModal('shortcuts'));
    document.body.appendChild(btn);
  }

  function openSettingsModal(initialTab = 'shortcuts') {
    let modal = document.getElementById('v2-settings-modal');
    if (modal) {
      modal.remove();
      return;
    }

    const cfg = ensureConfig();
    modal = document.createElement('div');
    modal.id = 'v2-settings-modal';
    modal.style.cssText = `
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.65);
      z-index: 10000; display: flex; align-items: center; justify-content: center;
    `;

    modal.innerHTML = `
      <div style="background:#ffffff;color:#0f172a;width:920px;max-width:95vw;height:84vh;border-radius:10px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 45px rgba(0,0,0,0.35);">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 20px;background:#0f172a;color:#fff;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="font-size:18px;">⚙</span>
            <strong style="font-size:16px;">Settings — Symbol Shortcuts & LaTeX Command Key</strong>
          </div>
          <button id="close-settings-modal" style="background:#334155;color:#fff;border:none;border-radius:5px;padding:5px 12px;cursor:pointer;">Close (Esc)</button>
        </div>

        <div style="display:flex;gap:8px;padding:10px 20px;background:#f1f5f9;border-bottom:1px solid #cbd5e1;">
          <button class="set-tab-btn" data-stab="shortcuts" style="padding:7px 14px;border-radius:6px;border:1px solid #94a3b8;cursor:pointer;font-weight:600;">
            1. Keyboard Shortcuts & Symbol Sets
          </button>
          <button class="set-tab-btn" data-stab="latex-key" style="padding:7px 14px;border-radius:6px;border:1px solid #94a3b8;cursor:pointer;font-weight:600;">
            2. LaTeX Command Key & Custom Macros
          </button>
        </div>

        <div id="settings-modal-body" style="flex:1;overflow:auto;padding:20px;"></div>
      </div>
    `;

    document.body.appendChild(modal);
    modal.querySelector('#close-settings-modal').onclick = () => modal.remove();

    function renderTab(tab) {
      modal.querySelectorAll('.set-tab-btn').forEach((b) => {
        const active = b.dataset.stab === tab;
        b.style.background = active ? '#1d4ed8' : '#fff';
        b.style.color = active ? '#fff' : '#0f172a';
      });

      const body = modal.querySelector('#settings-modal-body');

      if (tab === 'shortcuts') {
        body.innerHTML = `
          <h3 style="margin-top:0;">Keyboard Action Shortcuts</h3>
          <p style="font-size:13px;color:#475569;">Click any shortcut box and press your desired key combination (e.g., <code>Ctrl+Shift+L</code>, <code>Alt+G</code>). Changes save automatically.</p>
          <table style="width:100%;border-collapse:collapse;margin-bottom:24px;font-size:13px;">
            <thead>
              <tr style="background:#f8fafc;text-align:left;border-bottom:2px solid #cbd5e1;">
                <th style="padding:8px;">Category</th>
                <th style="padding:8px;">Action</th>
                <th style="padding:8px;">Shortcut Key Combo</th>
              </tr>
            </thead>
            <tbody>
              ${cfg.shortcuts
                .map(
                  (sc, idx) => `
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:8px;">${sc.category}</td>
                  <td style="padding:8px;"><strong>${sc.action}</strong></td>
                  <td style="padding:8px;">
                    <input class="sc-key-capture" data-scidx="${idx}" value="${sc.keys}" readonly
                      style="padding:5px 8px;border:1px solid #94a3b8;border-radius:4px;font-family:monospace;background:#f8fafc;cursor:pointer;width:150px;" />
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>

          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3 style="margin:0;">Symbol Set Key Sequences (Orthography & LaTeX Auto-Expansion)</h3>
            <button id="add-symbol-rule" style="background:#15803d;color:#fff;border:none;border-radius:5px;padding:6px 12px;cursor:pointer;">+ Add Symbol Shortcut</button>
          </div>
          <table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13px;">
            <thead>
              <tr style="background:#f8fafc;text-align:left;border-bottom:2px solid #cbd5e1;">
                <th style="padding:8px;">Symbol Set</th>
                <th style="padding:8px;">Key Sequence</th>
                <th style="padding:8px;">Output Symbol</th>
                <th style="padding:8px;">LaTeX Equivalent</th>
                <th style="padding:8px;"></th>
              </tr>
            </thead>
            <tbody>
              ${cfg.symbolSets
                .map(
                  (sym, idx) => `
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:6px;"><input class="sym-edit" data-idx="${idx}" data-field="set" value="${sym.set}" style="width:130px;padding:4px;" /></td>
                  <td style="padding:6px;"><input class="sym-edit" data-idx="${idx}" data-field="trigger" value="${sym.trigger}" style="width:90px;padding:4px;font-family:monospace;" /></td>
                  <td style="padding:6px;"><input class="sym-edit" data-idx="${idx}" data-field="symbol" value="${sym.symbol}" style="width:70px;padding:4px;font-size:16px;" /></td>
                  <td style="padding:6px;"><input class="sym-edit" data-idx="${idx}" data-field="latex" value="${sym.latex}" style="width:170px;padding:4px;font-family:monospace;" /></td>
                  <td style="padding:6px;"><button class="del-sym" data-idx="${idx}" style="color:#b91c1c;border:none;background:none;cursor:pointer;">Remove</button></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        `;

        // Record new key combination on keydown
        body.querySelectorAll('.sc-key-capture').forEach((inp) => {
          inp.addEventListener('keydown', (e) => {
            e.preventDefault();
            if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
            const parts = [];
            if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
            if (e.altKey) parts.push('Alt');
            if (e.shiftKey) parts.push('Shift');
            parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
            const combo = parts.join('+');
            inp.value = combo;
            cfg.shortcuts[Number(inp.dataset.scidx)].keys = combo;
            window.TypologyStore.commit();
          });
        });

        body.querySelectorAll('.sym-edit').forEach((inp) => {
          inp.addEventListener('input', () => {
            cfg.symbolSets[Number(inp.dataset.idx)][inp.dataset.field] = inp.value;
            window.TypologyStore.commit();
          });
        });

        body.querySelectorAll('.del-sym').forEach((btn) => {
          btn.addEventListener('click', () => {
            cfg.symbolSets.splice(Number(btn.dataset.idx), 1);
            window.TypologyStore.commit();
            renderTab('shortcuts');
          });
        });

        body.querySelector('#add-symbol-rule').addEventListener('click', () => {
          cfg.symbolSets.push({ id: `sym-${Date.now()}`, set: 'Custom Set', trigger: 'x=', symbol: 'χ', latex: '\\textipa{X}' });
          window.TypologyStore.commit();
          renderTab('shortcuts');
        });
      } else {
        const allCmds = getAllLatexCommands();
        body.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
            <input id="latex-key-filter" placeholder="Search LaTeX command, category, or usage..." style="flex:1;padding:8px 12px;border:1px solid #94a3b8;border-radius:6px;" />
            <button id="add-custom-latex" style="background:#1d4ed8;color:#fff;border:none;border-radius:6px;padding:8px 14px;cursor:pointer;font-weight:600;">+ Add Custom LaTeX Command</button>
          </div>

          <div id="custom-latex-form" style="display:none;background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:6px;margin-bottom:14px;">
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr 2fr auto;gap:8px;">
              <input id="new-tex-cat" placeholder="Category (e.g., Conlang)" />
              <input id="new-tex-cmd" placeholder="Command (e.g., \\obv)" />
              <input id="new-tex-syn" placeholder="Syntax (\\obv{x})" />
              <input id="new-tex-use" placeholder="How to use it..." />
              <button id="save-new-tex" style="background:#15803d;color:#fff;border:none;border-radius:4px;padding:6px 12px;cursor:pointer;">Save</button>
            </div>
          </div>

          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead>
              <tr style="background:#f8fafc;text-align:left;border-bottom:2px solid #cbd5e1;">
                <th style="padding:8px;">Category</th>
                <th style="padding:8px;">Command</th>
                <th style="padding:8px;">Syntax</th>
                <th style="padding:8px;">How to Use</th>
                <th style="padding:8px;">Copy</th>
              </tr>
            </thead>
            <tbody id="latex-key-tbody">
              ${allCmds
                .map(
                  (c) => `
                <tr class="latex-key-row" style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:8px;color:#334155;">${c.category}</td>
                  <td style="padding:8px;"><code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;color:#0f172a;">${c.command}</code></td>
                  <td style="padding:8px;"><code style="font-size:12px;color:#1e40af;">${c.syntax}</code></td>
                  <td style="padding:8px;">${c.usage}</td>
                  <td style="padding:8px;"><button class="copy-tex-cmd" data-cmd="${c.syntax.replace(/"/g, '"')}" style="padding:4px 8px;cursor:pointer;">Copy</button></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        `;

        body.querySelector('#latex-key-filter').addEventListener('input', (e) => {
          const q = e.target.value.toLowerCase();
          body.querySelectorAll('.latex-key-row').forEach((row) => {
            row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
          });
        });

        body.querySelector('#add-custom-latex').onclick = () => {
          const form = body.querySelector('#custom-latex-form');
          form.style.display = form.style.display === 'none' ? 'block' : 'none';
        };

        body.querySelector('#save-new-tex').onclick = () => {
          const category = body.querySelector('#new-tex-cat').value.trim() || 'Custom Macros';
          const command = body.querySelector('#new-tex-cmd').value.trim();
          const syntax = body.querySelector('#new-tex-syn').value.trim() || command;
          const usage = body.querySelector('#new-tex-use').value.trim() || 'User-defined LaTeX macro';
          if (!command) return;
          cfg.customLatexCommands.push({ category, command, syntax, usage });
          window.TypologyStore.commit();
          renderTab('latex-key');
        };

        body.querySelectorAll('.copy-tex-cmd').forEach((btn) => {
          btn.addEventListener('click', () => {
            navigator.clipboard?.writeText(btn.dataset.cmd);
            btn.textContent = 'Copied!';
            setTimeout(() => { btn.textContent = 'Copy'; }, 1000);
          });
        });
      }
    }

    modal.querySelectorAll('.set-tab-btn').forEach((b) => {
      b.addEventListener('click', () => renderTab(b.dataset.stab));
    });

    renderTab(initialTab);
  }

  // Global listener honoring the user's configured shortcut
  window.addEventListener('keydown', (e) => {
    const cfg = ensureConfig();
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');
    if (!['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
      parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
    }
    const pressed = parts.join('+');
    const paletteShortcut = cfg.shortcuts.find((s) => s.id === 'sc-palette')?.keys || 'Ctrl+Shift+L';

    if (pressed.toLowerCase() === paletteShortcut.toLowerCase()) {
      e.preventDefault();
      openSettingsModal('latex-key');
    }
  });

  return { injectGearButton, openSettingsModal, ensureConfig, getAllLatexCommands };
})();