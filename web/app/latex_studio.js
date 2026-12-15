// web/app/latex_studio.js
window.LatexStudio = (() => {
  function escapeTex(str) {
    return (str || '')
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/\^/g, '\\textasciicircum{}');
  }

  function buildInitialDocumentTex({ title, author, sections }) {
    const body = (sections || [])
      .map((s) => `\\section{${escapeTex(s.heading)}}\n${escapeTex(s.body)}\n`)
      .join('\n');

    return `\\documentclass[11pt]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage{tipa}
\\usepackage{expex}
\\usepackage{amsmath,amssymb}
\\usepackage{hyperref}

\\title{${escapeTex(title || 'Typology Index Document')}}
\\author{${escapeTex(author || '')}}
\\date{\\today}

\\begin{document}
\\maketitle

${body || '\\section{Introduction}\nWrite or edit your LaTeX content here.\n'}
\\end{document}`;
  }

  function buildInitialBeamerTex({ title, author, frames }) {
    const slides = (frames || [])
      .map((f) => {
        const items = (f.bullets || []).map((b) => `  \\item ${escapeTex(b)}`).join('\n');
        return `\\begin{frame}{${escapeTex(f.title)}}\n\\begin{itemize}\n${items}\n\\end{itemize}\n\\end{frame}\n`;
      })
      .join('\n');

    return `\\documentclass{beamer}
\\usetheme{Madrid}
\\usepackage[utf8]{inputenc}
\\usepackage{tipa}
\\usepackage{expex}

\\title{${escapeTex(title || 'Typology Presentation')}}
\\author{${escapeTex(author || '')}}

\\begin{document}
\\frame{\\titlepage}

${slides || '\\begin{frame}{Overview}\n\\begin{itemize}\n  \\item Edit slide LaTeX directly\n\\end{itemize}\n\\end{frame}\n'}
\\end{document}`;
  }

  // Lightweight live preview renderer for LaTeX documents and Beamer frames
  function renderTexPreviewHtml(texSource) {
    let html = (texSource || '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>');

    const titleMatch = html.match(/\\title\{([^}]*)\}/);
    const authorMatch = html.match(/\\author\{([^}]*)\}/);

    // Extract body between \begin{document} and \end{document} if present
    const docMatch = html.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
    let body = docMatch ? docMatch[1] : html;

    body = body
      .replace(/\\maketitle|\\frame\{\\titlepage\}/g, '')
      .replace(/\\begin\{frame\}\{([^}]*)\}([\s\S]*?)\\end\{frame\}/g, '<div style="border:1px solid #94a3b8;border-radius:8px;padding:14px;margin:12px 0;background:#f8fafc;"><h4 style="margin-top:0;color:#1e3a8a;border-bottom:1px solid #cbd5e1;padding-bottom:6px;">Slide: $1</h4>$2</div>')
      .replace(/\\begin\{block\}\{([^}]*)\}([\s\S]*?)\\end\{block\}/g, '<div style="background:#eff6ff;border-left:4px solid #2563eb;padding:8px 12px;margin:8px 0;"><strong>$1</strong><div>$2</div></div>')
      .replace(/\\section\*?\{([^}]*)\}/g, '<h2 style="border-bottom:1px solid #cbd5e1;padding-bottom:4px;">$1</h2>')
      .replace(/\\subsection\*?\{([^}]*)\}/g, '<h3>$1</h3>')
      .replace(/\\textbf\{([^}]*)\}/g, '<strong>$1</strong>')
      .replace(/\\textit\{([^}]*)\}/g, '<em>$1</em>')
      .replace(/\\textsc\{([^}]*)\}/g, '<span style="font-variant:small-caps;">$1</span>')
      .replace(/\\begin\{itemize\}/g, '<ul>')
      .replace(/\\end\{itemize\}/g, '</ul>')
      .replace(/\\begin\{enumerate\}/g, '<ol>')
      .replace(/\\end\{enumerate\}/g, '</ol>')
      .replace(/\\item\s+/g, '<li>')
      .replace(/\\sqsubseteq/g, '⊑')
      .replace(/\\equiv/g, '≡')
      .replace(/\\forall/g, '∀')
      .replace(/\\exists/g, '∃')
      .replace(/\\rightarrow/g, '→')
      .replace(/\n\n+/g, '<p></p>');

    const header = titleMatch
      ? `<div style="text-align:center;margin-bottom:18px;"><h1>${titleMatch[1]}</h1>${authorMatch ? `<div>${authorMatch[1]}</div>` : ''}</div>`
      : '';

    return `${header}<div style="line-height:1.6;">${body}</div>`;
  }

  // Opens an interactive split-pane LaTeX Editor for any Document or Presentation
  function openLatexEditor(item, kind = 'document') {
    const store = window.TypologyStore.get();
    const list = kind === 'presentation' ? store.presentations : store.documents;

    let record = item?.id ? list.find((x) => x.id === item.id) : null;
    if (!record) {
      record = {
        id: `${kind}-${Date.now()}`,
        title: item?.title || (kind === 'presentation' ? 'Untitled Presentation' : 'Untitled Document'),
        tex: item?.tex || (kind === 'presentation' ? buildInitialBeamerTex(item || {}) : buildInitialDocumentTex(item || {})),
        updatedAt: new Date().toISOString()
      };
      list.unshift(record);
      window.TypologyStore.commit();
    }

    let modal = document.getElementById('latex-editor-modal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'latex-editor-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.7);z-index:9800;display:flex;align-items:center;justify-content:center;';

    modal.innerHTML = `
      <div style="background:#fff;color:#0f172a;width:94vw;height:88vh;border-radius:10px;display:flex;flex-direction:column;overflow:hidden;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 18px;background:#0f172a;color:#fff;gap:12px;">
          <input id="tex-doc-title" value="${record.title}" style="font-size:15px;font-weight:600;padding:5px 10px;border-radius:5px;border:1px solid #475569;background:#1e293b;color:#fff;width:340px;" />
          <div style="display:flex;gap:8px;align-items:center;">
            <button id="tex-open-key" style="background:#2563eb;color:#fff;border:none;border-radius:5px;padding:6px 12px;cursor:pointer;">LaTeX Command Key</button>
            <button id="tex-insert-gloss" style="background:#334155;color:#fff;border:none;border-radius:5px;padding:6px 10px;cursor:pointer;">+ Gloss</button>
            <button id="tex-insert-frame" style="background:#334155;color:#fff;border:none;border-radius:5px;padding:6px 10px;cursor:pointer;">+ Slide Frame</button>
            <button id="tex-export-file" style="background:#15803d;color:#fff;border:none;border-radius:5px;padding:6px 12px;cursor:pointer;">Export .tex</button>
            <button id="tex-close-editor" style="background:#dc2626;color:#fff;border:none;border-radius:5px;padding:6px 12px;cursor:pointer;">Save & Close</button>
          </div>
        </div>

        <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;overflow:hidden;">
          <div style="display:flex;flex-direction:column;border-right:1px solid #cbd5e1;">
            <div style="padding:6px 12px;background:#f1f5f9;font-size:12px;font-weight:600;color:#334155;">
              Editable LaTeX Source (.tex) — Configured Symbol Shortcuts Active
            </div>
            <textarea id="tex-source-area" spellcheck="false" style="flex:1;width:100%;padding:14px;font-family:Consolas,monospace;font-size:13px;line-height:1.5;border:none;outline:none;resize:none;background:#0f172a;color:#e2e8f0;">${record.tex}</textarea>
          </div>

          <div style="display:flex;flex-direction:column;overflow:hidden;">
            <div style="padding:6px 12px;background:#f1f5f9;font-size:12px;font-weight:600;color:#334155;">
              Live Rendered Preview
            </div>
            <div id="tex-preview-pane" style="flex:1;padding:20px;overflow:auto;background:#ffffff;"></div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const area = modal.querySelector('#tex-source-area');
    const preview = modal.querySelector('#tex-preview-pane');
    const titleInput = modal.querySelector('#tex-doc-title');

    function sync() {
      record.title = titleInput.value;
      record.tex = area.value;
      record.updatedAt = new Date().toISOString();
      preview.innerHTML = renderTexPreviewHtml(record.tex);
      window.TypologyStore.commit();
    }

    // Bind user's configurable symbol shortcuts directly inside the LaTeX source editor
    area.addEventListener('keydown', (e) => {
      const cfg = window.SettingsAndShortcuts?.ensureConfig();
      if (!cfg) return;
      const parts = [];
      if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');
      if (!['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
        parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
      }
      const combo = parts.join('+').toLowerCase();

      const actionMap = {
        'sc-gl': '\\begingl\n\\gla  //\n\\glb  //\n\\glft `\' //\n\\endgl\n',
        'sc-ipa': '\\textipa{}',
        'sc-sub': '\\sqsubseteq ',
        'sc-forall': '\\forall ',
        'sc-exists': '\\exists ',
        'sc-obv': '\\textsc{obv}',
        'sc-log': '\\textsc{log}'
      };

      const matched = cfg.shortcuts.find((s) => s.keys.toLowerCase() === combo && actionMap[s.id]);
      if (matched) {
        e.preventDefault();
        insertAtCursor(area, actionMap[matched.id]);
        sync();
      }
    });

    area.addEventListener('input', () => {
      // Auto-expand symbolSet triggers into their LaTeX equivalents when followed by Space
      const cfg = window.SettingsAndShortcuts?.ensureConfig();
      if (cfg) {
        const pos = area.selectionStart;
        const before = area.value.slice(0, pos);
        for (const sym of cfg.symbolSets) {
          if (sym.trigger && sym.latex && before.endsWith(`${sym.trigger} `)) {
            const replaced = before.slice(0, before.length - (sym.trigger.length + 1)) + `${sym.latex} `;
            area.value = replaced + area.value.slice(pos);
            area.selectionStart = area.selectionEnd = replaced.length;
            break;
          }
        }
      }
      sync();
    });

    titleInput.addEventListener('input', sync);
    modal.querySelector('#tex-open-key').onclick = () => window.SettingsAndShortcuts?.openSettingsModal('latex-key');
    modal.querySelector('#tex-insert-gloss').onclick = () => {
      insertAtCursor(area, '\n\\begingl\n\\gla  //\n\\glb  //\n\\glft `\' //\n\\endgl\n');
      sync();
    };
    modal.querySelector('#tex-insert-frame').onclick = () => {
      insertAtCursor(area, '\n\\begin{frame}{New Slide}\n\\begin{itemize}\n  \\item Point 1\n\\end{itemize}\n\\end{frame}\n');
      sync();
    };
    modal.querySelector('#tex-export-file').onclick = () => {
      window.typologyDesktop?.exportFile({
        defaultName: `${record.title.replace(/[^a-z0-9]+/gi, '_')}.tex`,
        content: record.tex,
        isBase64: false
      });
    };
    modal.querySelector('#tex-close-editor').onclick = () => {
      sync();
      window.TypologyStore.persistNow();
      modal.remove();
    };

    sync();
  }

  function insertAtCursor(el, text) {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    el.value = el.value.slice(0, start) + text + el.value.slice(end);
    el.selectionStart = el.selectionEnd = start + text.length;
  }

  return {
    openLatexEditor,
    openConverterModal: (payload) => openLatexEditor(payload, payload.type === 'presentation' ? 'presentation' : 'document'),
    buildInitialDocumentTex,
    buildInitialBeamerTex
  };
})();