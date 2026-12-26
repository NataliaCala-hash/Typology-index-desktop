// web/app/office_latex_bridge.js
// Shared bidirectional bridge connecting StudioOffice Documents & Spreadsheets
// with LaTeX (.tex), VisualMathStudio, VisualTreeStudio/HPSG, and workspace gating.

window.OfficeLatexBridge = (() => {
  function escapeTex(str) {
    return String(str ?? '')
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1')
      .replace(/⊕/g, '\\oplus ');
  }

  function unescapeTex(str) {
    return String(str ?? '')
      .replace(/\\textbackslash\{\}/g, '\\')
      .replace(/\\([&%$#_{}])/g, '$1')
      .replace(/\\oplus\s*/g, '⊕');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  /**
   * Courses and Worldbuilding workspaces span multiple languages/polities, so they
   * must never expose "Apply to Language Page" actions.
   */
  function canApplyToLanguagePage(ownerObj, options = {}) {
    if (options.allowLanguagePageApply === false) return false;
    if (options.workspaceKind === 'courses' || options.workspaceKind === 'worldbuilding') {
      return false;
    }
    if (ownerObj && (Array.isArray(ownerObj.factions) || Array.isArray(ownerObj.programs))) {
      return false;
    }
    return Boolean(options.allowLanguagePageApply);
  }

  function htmlFragmentToLatex(html, isBookClass = false) {
    const raw = String(html || '').trim();
    if (!raw) return '';

    if (typeof document === 'undefined') {
      return escapeTex(raw.replace(/<[^>]+>/g, ' '));
    }

    const container = document.createElement('div');
    container.innerHTML = raw;

    function walk(node) {
      if (node.nodeType === 3) {
        return escapeTex(node.textContent || '');
      }
      if (node.nodeType !== 1) return '';

      const tag = node.tagName.toLowerCase();
      if (tag === 'pre' && node.dataset && node.dataset.rawLatex) {
        return `\n${node.dataset.rawLatex.trim()}\n`;
      }

      const inner = [...node.childNodes].map(walk).join('');
      if (tag === 'b' || tag === 'strong') return `\\textbf{${inner}}`;
      if (tag === 'i' || tag === 'em') return `\\textit{${inner}}`;
      if (tag === 'u') return `\\underline{${inner}}`;
      if (tag === 'code') return `\\texttt{${inner}}`;
      if (tag === 'h1') return isBookClass ? `\n\\chapter{${inner.trim()}}\n` : `\n\\section{${inner.trim()}}\n`;
      if (tag === 'h2') return isBookClass ? `\n\\section{${inner.trim()}}\n` : `\n\\subsection{${inner.trim()}}\n`;
      if (tag === 'h3') return isBookClass ? `\n\\subsection{${inner.trim()}}\n` : `\n\\subsubsection{${inner.trim()}}\n`;
      if (tag === 'ul') return `\n\\begin{itemize}\n${inner}\\end{itemize}\n`;
      if (tag === 'ol') return `\n\\begin{enumerate}\n${inner}\\end{enumerate}\n`;
      if (tag === 'li') return `  \\item ${inner.trim()}\n`;
      if (tag === 'blockquote') return `\n\\begin{quote}\n${inner.trim()}\n\\end{quote}\n`;
      if (tag === 'br') return ' \\\\\n';
      if (tag === 'p' || tag === 'div') return `${inner.trim()}\n\n`;
      return inner;
    }

    return walk(container).replace(/\n{3,}/g, '\n\n').trim();
  }

  function compileDocumentToLatex(doc, options = {}) {
    const title = doc?.title || 'Untitled Document';
    const docClass = doc?.docClass || options.docClass || 'article';
    const basePt = Number(doc?.baseFontSize) || 11;
    const isBook = docClass === 'book' || docClass === 'report';
    const pages = Array.isArray(doc?.pages) && doc.pages.length
      ? doc.pages
      : [{ title: 'Page 1', html: doc?.body || doc?.htmlContent || '' }];

    const separator = isBook ? '\n\n\\clearpage\n\n' : '\n\n\\newpage\n\n';
    const body = pages
      .map((pg, idx) => {
        const heading = `% --- ${pg.title || `Page ${idx + 1}`} ---`;
        const tex = pg.rawLatex
          ? String(pg.rawLatex)
          : htmlFragmentToLatex(pg.html || '', isBook);
        return `${heading}\n${tex}`;
      })
      .join(separator);

    return [
      `\\documentclass[${basePt}pt]{${docClass}}`,
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage{tipa,expex,forest,amsmath,amssymb,booktabs,tikz,pgfplots}',
      `\\title{${escapeTex(title)}}`,
      '\\date{\\today}',
      '\\begin{document}',
      '\\maketitle',
      isBook ? '\\tableofcontents\n\\clearpage' : '',
      body,
      '\\end{document}'
    ]
      .filter(Boolean)
      .join('\n');
  }

  function parseLatexToDocumentPages(texSource, existingDoc = null) {
    const src = String(texSource || '');
    const bodyMatch = src.match(/\\begin\{document\}([\s\S]*?)(?:\\end\{document\}|$)/);
    let body = (bodyMatch ? bodyMatch[1] : src)
      .replace(/\\maketitle/g, '')
      .replace(/\\tableofcontents/g, '')
      .trim();

    const titleMatch = src.match(/\\title\{([^}]*)\}/);
    const title = titleMatch ? unescapeTex(titleMatch[1]).trim() : (existingDoc?.title || 'Imported LaTeX Document');

    const rawChunks = body.split(/\\newpage|\\clearpage/g).map((s) => s.trim()).filter(Boolean);
    const chunks = rawChunks.length ? rawChunks : [body];

    const pages = chunks.map((chunk, idx) => {
      const preservedBlocks = [];
      const scrubbed = chunk.replace(
        /\\begin\{(forest|tikzpicture|tabular|longtable|aligned|cases)\}[\s\S]*?\\end\{\1\}|\\ex\s*\\begingl[\s\S]*?\\endgl\s*\\xe/g,
        (block) => {
          const token = `@@LATEXBLOCK${preservedBlocks.length}@@`;
          preservedBlocks.push(block.trim());
          return token;
        }
      );

      let html = scrubbed
        .replace(/\\chapter\{([^}]*)\}/g, (_, t) => `<h1>${escapeHtml(unescapeTex(t))}</h1>`)
        .replace(/\\section\{([^}]*)\}/g, (_, t) => `<h2>${escapeHtml(unescapeTex(t))}</h2>`)
        .replace(/\\subsection\{([^}]*)\}/g, (_, t) => `<h3>${escapeHtml(unescapeTex(t))}</h3>`)
        .replace(/\\textbf\{([^}]*)\}/g, (_, t) => `<strong>${escapeHtml(unescapeTex(t))}</strong>`)
        .replace(/\\textit\{([^}]*)\}/g, (_, t) => `<em>${escapeHtml(unescapeTex(t))}</em>`)
        .replace(/\\underline\{([^}]*)\}/g, (_, t) => `<u>${escapeHtml(unescapeTex(t))}</u>`);

      const paras = html
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => {
          if (/^<h[1-3]>/.test(p)) return p;
          if (/^@@LATEXBLOCK\d+@@$/.test(p)) {
            const bIdx = Number(p.match(/\d+/)[0]);
            const rawTex = preservedBlocks[bIdx] || '';
            return `<pre data-raw-latex="${escapeHtml(rawTex)}" style="background:var(--th-bg);color:var(--text);padding:8px;border-left:3px solid #38bdf8;font-family:monospace;white-space:pre-wrap;">${escapeHtml(rawTex)}</pre>`;
          }
          return `<p>${p.replace(/@@LATEXBLOCK(\d+)@@/g, (_m, i) => escapeHtml(preservedBlocks[Number(i)] || ''))}</p>`;
        });

      return {
        id: existingDoc?.pages?.[idx]?.id || `pg-${Date.now()}-${idx}`,
        title: `Page ${idx + 1}`,
        html: paras.join('\n')
      };
    });

    return {
      title,
      pages
    };
  }

  function compileSheetToLatex(sheet) {
    const rows = Array.isArray(sheet?.rows) && sheet.rows.length ? sheet.rows : [['']];
    const cols = Math.max(1, ...rows.map((r) => (Array.isArray(r) ? r.length : 1)));
    const spec = `|${Array(cols).fill('l').join('|')}|`;
    const body = rows
      .map((row, ri) => {
        const cells = Array.from({ length: cols }, (_, ci) => escapeTex(row?.[ci] ?? ''));
        return `${cells.join(' & ')} \\\\${ri === 0 ? ' \\hline' : ''}`;
      })
      .join('\n');

    return `\\begin{tabular}{${spec}}\n\\hline\n${body}\n\\hline\n\\end{tabular}`;
  }

  function parseLatexToSheetRows(texSource) {
    const src = String(texSource || '');
    const envMatch = src.match(/\\begin\{(?:tabular|longtable)\}(?:\{[^}]*\})?([\s\S]*?)\\end\{(?:tabular|longtable)\}/);
    const inner = (envMatch ? envMatch[1] : src)
      .replace(/\\hline|\\toprule|\\midrule|\\bottomrule/g, '')
      .trim();

    const rawRows = inner
      .split(/\\\\/g)
      .map((line) => line.trim())
      .filter(Boolean);

    if (!rawRows.length) return [['Column A', 'Column B'], ['', '']];

    const rows = rawRows.map((line) =>
      line.split('&').map((cell) => unescapeTex(cell.trim()))
    );
    const maxCols = Math.max(...rows.map((r) => r.length));
    return rows.map((r) => [...r, ...Array(Math.max(0, maxCols - r.length)).fill('')]);
  }

  function inferMathBindingFromSheet(sheet) {
    const headers = (sheet?.rows?.[0] || []).map((h) => String(h || '').trim());
    return {
      sheetTitle: sheet?.title || 'DataSheet',
      colX: headers[0] || 'x',
      colY: headers[1] || 'y',
      colGroup: headers[2] || 'group'
    };
  }

  function openVisualMathModal(initialModel, onInsertLatex) {
    if (window.VisualMathStudio?.openModal) {
      window.VisualMathStudio.openModal(initialModel, onInsertLatex);
      return true;
    }
    if (!window.VisualMathStudio?.render || typeof document === 'undefined') return false;

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    let currentLatex = '';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:1120px;height:84vh;display:flex;flex-direction:column;">
        <div id="topbar">
          <strong>∑ Visual Math & Code Creator → LaTeX</strong>
          <div class="row">
            <button type="button" class="btn" id="vmm-insert">Insert into Editor</button>
            <button type="button" class="btn danger" id="vmm-close">Close</button>
          </div>
        </div>
        <div id="vmm-host" style="flex:1;overflow:auto;padding:12px;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const model = initialModel || window.VisualMathStudio.createDefaultModel?.() || {};
    window.VisualMathStudio.render(modal.querySelector('#vmm-host'), model, (_m, tex) => {
      currentLatex = tex;
    });

    modal.querySelector('#vmm-close').onclick = () => modal.remove();
    modal.querySelector('#vmm-insert').onclick = () => {
      const tex = currentLatex || window.VisualMathStudio.modelToLatex?.(model) || '';
      if (tex && typeof onInsertLatex === 'function') onInsertLatex(tex);
      modal.remove();
    };
    return true;
  }

  function openVisualTreeModal(onInsertLatex) {
    if (window.StudioLatex?.openVisualStructureBuilder) {
      window.StudioLatex.openVisualStructureBuilder(onInsertLatex);
      return true;
    }
    if (window.VisualTreeStudio?.openModal) {
      window.VisualTreeStudio.openModal(onInsertLatex);
      return true;
    }
    return false;
  }

  return {
    canApplyToLanguagePage,
    htmlFragmentToLatex,
    compileDocumentToLatex,
    parseLatexToDocumentPages,
    compileSheetToLatex,
    parseLatexToSheetRows,
    inferMathBindingFromSheet,
    openVisualMathModal,
    openVisualTreeModal
  };
})();