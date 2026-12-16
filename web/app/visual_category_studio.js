// web/app/visual_category_studio.js
// Visual Category Theory Model Creator (Commutative Diagrams, Functors, Natural Transformations,
// Pullbacks/Pushouts, and Categorical Type Theory Correspondence) with Bidirectional Visual Diagram <-> tikz-cd LaTeX <-> Python Translation.
window.VisualCategoryStudio = (() => {
  function getTT() {
    if (window.TypeTheoryEngine) return window.TypeTheoryEngine;
    return {
      TYPE_TEMPLATES: {
        pi_dep: { label: 'Dependent Product (Pi)', context: 'x : A', term: 'lam x => f(x)', typeExpr: 'Pi(x : A). B(x)' },
        sigma_dep: { label: 'Dependent Pair (Sigma)', context: 'A : Type', term: 'pair(a, b)', typeExpr: 'Sigma(x : A). B(x)' },
        id_path: { label: 'Identity Type (Id_A)', context: 'a : A', term: 'refl(a)', typeExpr: 'Id(A, a, a)' }
      },
      toLatex: (s) => `${s.context || 'Γ'} \\vdash ${s.term || 't'} : ${s.typeExpr || 'T'}`,
      toPython: (s) => `# Type Theory\nSPEC = ${JSON.stringify(s || {})}`,
      parseFromLatexOrPython: (raw, fb) => {
        const m = String(raw || '').match(/(.+?)\\vdash\s*(.+?)\s*:\s*(.+)$/);
        if (m) return { context: m[1].trim(), term: m[2].trim(), typeExpr: m[3].trim() };
        const cm = String(raw || '').match(/"context"\s*:\s*"([^"]*)"/);
        const tm = String(raw || '').match(/"term"\s*:\s*"([^"]*)"/);
        const ym = String(raw || '').match(/"typeExpr"\s*:\s*"([^"]*)"/);
        if (cm || tm || ym) {
          return {
            context: cm ? cm[1] : (fb?.context || 'Γ'),
            term: tm ? tm[1] : (fb?.term || 't'),
            typeExpr: ym ? ym[1] : (fb?.typeExpr || 'T')
          };
        }
        return { ...(fb || { context: 'Γ', term: 't', typeExpr: 'T' }) };
      }
    };
  }

  function createDefaultDiagram() {
    return {
      rows: 2,
      cols: 2,
      colSep: 'large',
      rowSep: 'large',
      objects: [
        { id: 'o1', row: 0, col: 0, label: 'A' },
        { id: 'o2', row: 0, col: 1, label: 'B' },
        { id: 'o3', row: 1, col: 0, label: 'C' },
        { id: 'o4', row: 1, col: 1, label: 'D' }
      ],
      arrows: [
        { id: 'a1', from: 'o1', to: 'o2', label: 'f', style: 'arrow', swap: false, bend: 0 },
        { id: 'a2', from: 'o1', to: 'o3', label: 'g', style: 'arrow', swap: true, bend: 0 },
        { id: 'a3', from: 'o2', to: 'o4', label: 'h', style: 'arrow', swap: false, bend: 0 },
        { id: 'a4', from: 'o3', to: 'o4', label: 'k', style: 'arrow', swap: true, bend: 0 }
      ],
      typeTheory: {
        context: 'a : A',
        term: 'h(f(a)) = k(g(a))',
        typeExpr: 'Id(D, h(f(a)), k(g(a)))'
      }
    };
  }

  const PRESETS = {
    square: { label: 'Commutative Square (Path Equality Id_D)', data: createDefaultDiagram() },
    pullback: {
      label: 'Pullback Square (Dependent Pair / Fiber Product Σ)',
      data: {
        rows: 2, cols: 2, colSep: 'large', rowSep: 'large',
        objects: [
          { id: 'o1', row: 0, col: 0, label: 'X \\times_Z Y' },
          { id: 'o2', row: 0, col: 1, label: 'X' },
          { id: 'o3', row: 1, col: 0, label: 'Y' },
          { id: 'o4', row: 1, col: 1, label: 'Z' }
        ],
        arrows: [
          { id: 'a1', from: 'o1', to: 'o2', label: 'p_1', style: 'arrow', swap: false, bend: 0 },
          { id: 'a2', from: 'o1', to: 'o3', label: 'p_2', style: 'arrow', swap: true, bend: 0 },
          { id: 'a3', from: 'o2', to: 'o4', label: 'f', style: 'arrow', swap: false, bend: 0 },
          { id: 'a4', from: 'o3', to: 'o4', label: 'g', style: 'arrow', swap: true, bend: 0 },
          { id: 'a5', from: 'o1', to: 'o4', label: '\\lrcorner', style: 'phantom', swap: false, bend: 0 }
        ],
        typeTheory: {
          context: 'x : X, y : Y',
          term: 'pair(x, pair(y, p))',
          typeExpr: 'Sigma(x : X). Sigma(y : Y). Id(Z, f(x), g(y))'
        }
      }
    },
    ccc_exp: {
      label: 'Cartesian Closed Adjunction (Currying / Π-Type)',
      data: {
        rows: 2, cols: 2, colSep: 'large', rowSep: 'large',
        objects: [
          { id: 'o1', row: 0, col: 0, label: 'C \\times A' },
          { id: 'o2', row: 0, col: 1, label: 'B^A \\times A' },
          { id: 'o3', row: 1, col: 1, label: 'B' }
        ],
        arrows: [
          { id: 'a1', from: 'o1', to: 'o2', label: '\\lambda(f) \\times \\mathrm{id}_A', style: 'dashed', swap: false, bend: 0 },
          { id: 'a2', from: 'o2', to: 'o3', label: '\\mathrm{eval}', style: 'arrow', swap: false, bend: 0 },
          { id: 'a3', from: 'o1', to: 'o3', label: 'f', style: 'arrow', swap: true, bend: 0 }
        ],
        typeTheory: {
          context: 'c : C, a : A',
          term: 'app(lam a => f(c, a), a)',
          typeExpr: 'Id(B, app(lam a => f(c, a), a), f(c, a))'
        }
      }
    },
    nattrans: {
      label: 'Natural Transformation (F ⇒ G)',
      data: {
        rows: 2, cols: 2, colSep: 'large', rowSep: 'large',
        objects: [
          { id: 'o1', row: 0, col: 0, label: 'F(X)' },
          { id: 'o2', row: 0, col: 1, label: 'G(X)' },
          { id: 'o3', row: 1, col: 0, label: 'F(Y)' },
          { id: 'o4', row: 1, col: 1, label: 'G(Y)' }
        ],
        arrows: [
          { id: 'a1', from: 'o1', to: 'o2', label: '\\eta_X', style: 'Rightarrow', swap: false, bend: 0 },
          { id: 'a2', from: 'o1', to: 'o3', label: 'F(f)', style: 'arrow', swap: true, bend: 0 },
          { id: 'a3', from: 'o2', to: 'o4', label: 'G(f)', style: 'arrow', swap: false, bend: 0 },
          { id: 'a4', from: 'o3', to: 'o4', label: '\\eta_Y', style: 'Rightarrow', swap: true, bend: 0 }
        ],
        typeTheory: {
          context: 'X : Type, Y : Type, f : X -> Y',
          term: 'eta',
          typeExpr: 'Pi(X : Type). F(X) -> G(X)'
        }
      }
    },
    triangle: {
      label: 'Universal Property Triangle',
      data: {
        rows: 2, cols: 2, colSep: 'large', rowSep: 'large',
        objects: [
          { id: 'o1', row: 0, col: 0, label: 'A' },
          { id: 'o2', row: 0, col: 1, label: 'B' },
          { id: 'o3', row: 1, col: 1, label: 'C' }
        ],
        arrows: [
          { id: 'a1', from: 'o1', to: 'o2', label: 'f', style: 'hook', swap: false, bend: 0 },
          { id: 'a2', from: 'o2', to: 'o3', label: 'g', style: 'two heads', swap: false, bend: 0 },
          { id: 'a3', from: 'o1', to: 'o3', label: '\\exists!\\,h', style: 'dashed', swap: true, bend: 0 }
        ],
        typeTheory: {
          context: 'f : A -> B, g : B -> C',
          term: 'lam x => g(f(x))',
          typeExpr: 'Pi(x : A). C'
        }
      }
    }
  };

  function computeDirCode(r1, c1, r2, c2) {
    let dir = '';
    const dr = r2 - r1;
    const dc = c2 - c1;
    if (dr > 0) dir += 'd'.repeat(dr);
    if (dr < 0) dir += 'u'.repeat(-dr);
    if (dc > 0) dir += 'r'.repeat(dc);
    if (dc < 0) dir += 'l'.repeat(-dc);
    return dir || 'r';
  }

  function diagramToTikzCd(diag) {
    const objById = new Map(diag.objects.map((o) => [o.id, o]));
    const grid = Array.from({ length: diag.rows }, () => Array.from({ length: diag.cols }, () => ''));

    for (const o of diag.objects) {
      if (o.row >= 0 && o.row < diag.rows && o.col >= 0 && o.col < diag.cols) {
        const outgoing = diag.arrows.filter((a) => a.from === o.id);
        const arrowStrs = outgoing.map((a) => {
          const target = objById.get(a.to);
          if (!target) return '';
          const dir = computeDirCode(o.row, o.col, target.row, target.col);
          const opts = [dir];
          if (a.label) opts.push(`"${a.label}"${a.swap ? "'" : ''}`);
          if (a.style && a.style !== 'arrow') opts.push(a.style);
          if (a.style === 'phantom') opts.push('very near start');
          if (Number(a.bend) > 0) opts.push(`bend left=${a.bend}`);
          if (Number(a.bend) < 0) opts.push(`bend right=${Math.abs(a.bend)}`);
          return `\\arrow[${opts.join(', ')}]`;
        }).filter(Boolean);

        grid[o.row][o.col] = `${o.label}${arrowStrs.length ? ' ' + arrowStrs.join(' ') : ''}`;
      }
    }

    const sepOpts = [];
    if (diag.colSep && diag.colSep !== 'normal') sepOpts.push(`column sep=${diag.colSep}`);
    if (diag.rowSep && diag.rowSep !== 'normal') sepOpts.push(`row sep=${diag.rowSep}`);
    const optHeader = sepOpts.length ? `[${sepOpts.join(', ')}]` : '';

    const body = grid.map((row) => '  ' + row.join(' & ')).join(' \\\\\n');
    return `\\begin{tikzcd}${optHeader}\n${body}\n\\end{tikzcd}`;
  }

  function diagramToPython(diag) {
    const tt = getTT();
    const spec = diag.typeTheory || { context: 'Γ', term: 'f', typeExpr: 'A -> B' };
    const objById = new Map(diag.objects.map((o) => [o.id, o.label]));
    const morphisms = (diag.arrows || []).map((a) =>
      `    {"name": ${JSON.stringify(a.label || 'f')}, "domain": ${JSON.stringify(objById.get(a.from) || 'A')}, "codomain": ${JSON.stringify(objById.get(a.to) || 'B')}, "style": ${JSON.stringify(a.style || 'arrow')}},`
    );
    return `${tt.toPython(spec)}\nOBJECTS = ${JSON.stringify(diag.objects.map((o) => o.label))}\nMORPHISMS = [\n${morphisms.join('\n')}\n]\n`;
  }

  function parseTikzCdToDiagram(latex, existingDiag = null) {
    const text = String(latex || '').trim();
    const m = text.match(/\\begin\{tikzcd\}(?:\[([^\]]*)\])?([\s\S]*?)\\end\{tikzcd\}/);
    const optStr = m ? m[1] || '' : '';
    const inner = m ? m[2].trim() : text;

    let colSep = 'large';
    let rowSep = 'large';
    const cs = optStr.match(/column sep\s*=\s*([^,\]]+)/);
    const rs = optStr.match(/row sep\s*=\s*([^,\]]+)/);
    if (cs) colSep = cs[1].trim();
    if (rs) rowSep = rs[1].trim();

    const rowStrs = inner.split(/\\\\/).map((r) => r.trim()).filter((r, i, arr) => r.length > 0 || i < arr.length - 1);
    const objects = [];
    const pendingArrows = [];
    let maxCols = 1;

    rowStrs.forEach((rowStr, rIdx) => {
      const cells = rowStr.split('&');
      maxCols = Math.max(maxCols, cells.length);
      cells.forEach((rawCell, cIdx) => {
        const cell = rawCell.trim();
        if (!cell) return;

        const arrowRegex = /\\(?:arrow|ar)\[([^\]]+)\]/g;
        let match;
        const cellArrows = [];
        while ((match = arrowRegex.exec(cell)) !== null) {
          cellArrows.push(match[1]);
        }
        const label = cell.replace(arrowRegex, '').trim();
        const objId = `o-${rIdx}-${cIdx}`;
        if (label || cellArrows.length) {
          objects.push({ id: objId, row: rIdx, col: cIdx, label: label || '\\bullet' });
        }

        for (const optRaw of cellArrows) {
          const parts = optRaw.split(',').map((p) => p.trim()).filter(Boolean);
          let dir = '';
          let aLabel = '';
          let swap = false;
          let style = 'arrow';
          let bend = 0;

          for (const p of parts) {
            if (/^[udlr]+$/.test(p)) dir = p;
            else if (p.startsWith('"')) {
              const lm = p.match(/^"([^"]*)"(')?/);
              if (lm) { aLabel = lm[1]; if (lm[2]) swap = true; }
            } else if (p === 'swap' || p === "'") swap = true;
            else if (['dashed', 'hook', 'two heads', 'tail', 'Rightarrow', 'maps to', 'equal', 'phantom'].includes(p)) style = p;
            else if (p.startsWith('bend left')) {
              const bm = p.match(/=\s*(\d+)/);
              bend = bm ? Number(bm[1]) : 25;
            } else if (p.startsWith('bend right')) {
              const bm = p.match(/=\s*(\d+)/);
              bend = -(bm ? Number(bm[1]) : 25);
            }
          }

          let tr = rIdx, tc = cIdx;
          for (const ch of dir) {
            if (ch === 'd') tr++;
            if (ch === 'u') tr--;
            if (ch === 'r') tc++;
            if (ch === 'l') tc--;
          }
          pendingArrows.push({ from: objId, tr, tc, label: aLabel, style, swap, bend });
        }
      });
    });

    const arrows = [];
    pendingArrows.forEach((pa, idx) => {
      let target = objects.find((o) => o.row === pa.tr && o.col === pa.tc);
      if (!target && pa.tr >= 0 && pa.tc >= 0) {
        target = { id: `o-${pa.tr}-${pa.tc}`, row: pa.tr, col: pa.tc, label: '\\bullet' };
        objects.push(target);
      }
      if (target) {
        arrows.push({
          id: `a-${idx + 1}`,
          from: pa.from,
          to: target.id,
          label: pa.label,
          style: pa.style,
          swap: pa.swap,
          bend: pa.bend
        });
      }
    });

    return {
      rows: Math.max(2, rowStrs.length),
      cols: Math.max(2, maxCols),
      colSep,
      rowSep,
      objects,
      arrows,
      typeTheory: existingDiag?.typeTheory || { context: 'Γ', term: arrows[0]?.label || 'f', typeExpr: 'A -> B' }
    };
  }

  function render(container, initialDiagram, onChange) {
    let diag = initialDiagram || createDefaultDiagram();
    if (!diag.typeTheory) diag.typeTheory = { context: 'Γ', term: 'f', typeExpr: 'A -> B' };
    let selectedObjId = null;
    let arrowStartObjId = null;
    let mode = 'select'; // 'select' | 'add-arrow'
    let codeTab = 'tikz'; // 'tikz' | 'tt-latex' | 'python'

    const notify = () => {
      if (typeof onChange === 'function') onChange(diag, diagramToTikzCd(diag));
    };

    function draw() {
      const tt = getTT();
      const tikzCode = diagramToTikzCd(diag);
      const ttLatexCode = tt.toLatex(diag.typeTheory);
      const pyCode = diagramToPython(diag);
      const activeCode = codeTab === 'python' ? pyCode : codeTab === 'tt-latex' ? ttLatexCode : tikzCode;

      const cellW = 140;
      const cellH = 110;
      const padX = 75;
      const padY = 60;
      const svgW = Math.max(380, padX * 2 + (diag.cols - 1) * cellW);
      const svgH = Math.max(260, padY * 2 + (diag.rows - 1) * cellH);

      container.innerHTML = `
        <div class="card" style="border-left:4px solid #7c3aed;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">∘ Visual Category Theory & Type Theory Creator (Diagram ↔ LaTeX ↔ Python)</h3>
            <div class="row">
              <select id="vc-preset">
                <option value="">Load Category / Type Theory Preset...</option>
                ${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join('')}
              </select>
              <button type="button" class="btn secondary" id="vc-copy-tikz">Copy Code</button>
              <button type="button" class="btn ghost" id="vc-export-tex">Export .tex / .py</button>
            </div>
          </div>

          <div class="row" style="margin-bottom:10px;gap:8px;">
            <button type="button" class="btn ${mode === 'select' ? '' : 'ghost'}" id="vc-mode-sel">🖱️ Select / Place Object</button>
            <button type="button" class="btn ${mode === 'add-arrow' ? '' : 'ghost'}" id="vc-mode-arr">➝ Draw Morphism / Functor</button>
            <label style="font-size:12px;">Rows: <input id="vc-rows" type="number" min="1" max="6" value="${diag.rows}" style="width:48px;" /></label>
            <label style="font-size:12px;">Cols: <input id="vc-cols" type="number" min="1" max="6" value="${diag.cols}" style="width:48px;" /></label>
            <span style="font-size:11.5px;color:var(--muted);">
              ${mode === 'add-arrow' ? (arrowStartObjId ? 'Click target object to finish morphism...' : 'Click source object to start morphism...') : 'Click any grid slot to add/select an object.'}
            </span>
          </div>

          <div class="grid-2" style="align-items:start;">
            <div>
              <div style="overflow:auto;background:#ffffff;border:2px solid var(--card-border);border-radius:6px;padding:6px;">
                <svg id="vc-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" style="display:block;margin:auto;user-select:none;"></svg>
              </div>
              <div id="vc-inspector" style="margin-top:10px;"></div>

              <div class="card" style="padding:8px 10px;margin-top:10px;border-left:3px solid #7c3aed;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong style="font-size:11.5px;">📐 Categorical Type Theory Correspondence (CCC / LCC)</strong>
                  <select id="vc-tt-tpl" style="font-size:11px;">
                    <option value="">Type Template...</option>
                    ${Object.entries(tt.TYPE_TEMPLATES || {}).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
                  </select>
                </div>
                <div class="grid-3" style="gap:6px;">
                  <input id="vc-tt-ctx" class="mono" value="${(diag.typeTheory.context || '').replace(/"/g, '"')}" placeholder="Context (Γ)" />
                  <input id="vc-tt-term" class="mono" value="${(diag.typeTheory.term || '').replace(/"/g, '"')}" placeholder="Term (t)" />
                  <input id="vc-tt-type" class="mono" value="${(diag.typeTheory.typeExpr || '').replace(/"/g, '"')}" placeholder="Type (Π/Σ/Id)" />
                </div>
              </div>
            </div>

            <div>
              <div class="row" style="justify-content:space-between;margin-bottom:4px;gap:5px;">
                <div class="row" style="gap:4px;">
                  <button type="button" class="btn ${codeTab === 'tikz' ? '' : 'ghost'}" id="vc-tab-tikz" style="padding:3px 7px;font-size:11px;">tikz-cd LaTeX</button>
                  <button type="button" class="btn ${codeTab === 'tt-latex' ? '' : 'ghost'}" id="vc-tab-tttex" style="padding:3px 7px;font-size:11px;">Type LaTeX</button>
                  <button type="button" class="btn ${codeTab === 'python' ? '' : 'ghost'}" id="vc-tab-py" style="padding:3px 7px;font-size:11px;">Python</button>
                </div>
                <button type="button" class="btn" id="vc-parse-tikz" style="padding:3px 9px;font-size:11px;">⇄ Sync Code → Model</button>
              </div>
              <textarea id="vc-tikz-in" class="mono" rows="8" style="width:100%;margin-bottom:10px;">${activeCode}</textarea>

              <h4 style="margin:0 0 6px 0;">Morphisms & Natural Transformations (${diag.arrows.length})</h4>
              <div id="vc-arrows-list" style="max-height:220px;overflow:auto;"></div>
            </div>
          </div>
        </div>
      `;

      renderSvg(svgW, svgH, cellW, cellH, padX, padY);
      renderInspector();
      renderArrowsList();
      wireEvents();
    }

    function renderSvg(svgW, svgH, cellW, cellH, padX, padY) {
      const svg = container.querySelector('#vc-svg');
      const objPos = (o) => ({ x: padX + o.col * cellW, y: padY + o.row * cellH });
      const objById = new Map(diag.objects.map((o) => [o.id, o]));

      let html = `
        <defs>
          <marker id="vc-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f172a"/>
          </marker>
          <marker id="vc-twohead" viewBox="0 0 16 10" refX="14" refY="5" markerWidth="11" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 8 5 L 0 9 z M 6 1 L 14 5 L 6 9 z" fill="#0f172a"/>
          </marker>
        </defs>
      `;

      for (let r = 0; r < diag.rows; r++) {
        for (let c = 0; c < diag.cols; c++) {
          const x = padX + c * cellW;
          const y = padY + r * cellH;
          html += `<circle class="vc-slot" data-r="${r}" data-c="${c}" cx="${x}" cy="${y}" r="18" fill="rgba(148,163,184,0.1)" stroke="rgba(148,163,184,0.35)" stroke-dasharray="3,3" style="cursor:pointer;" />`;
        }
      }

      for (const a of diag.arrows) {
        const o1 = objById.get(a.from);
        const o2 = objById.get(a.to);
        if (!o1 || !o2) continue;
        const p1 = objPos(o1);
        const p2 = objPos(o2);
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        const sx = p1.x + ux * 26;
        const sy = p1.y + uy * 26;
        const ex = p2.x - ux * 26;
        const ey = p2.y - uy * 26;

        const mx = (sx + ex) / 2;
        const my = (sy + ey) / 2;
        const nx = -uy;
        const ny = ux;
        const bendPx = Number(a.bend || 0) * 1.4;
        const cx = mx + nx * bendPx;
        const cy = my + ny * bendPx;

        if (a.style === 'phantom') {
          html += `<text x="${sx + ux * 10}" y="${sy + uy * 14}" font-size="16" fill="#0f172a" font-family="Georgia,serif">${a.label === '\\lrcorner' ? '⌟' : a.label}</text>`;
          continue;
        }

        const dash = a.style === 'dashed' ? 'stroke-dasharray="5,4"' : '';
        const markerEnd = a.style === 'two heads' ? 'url(#vc-twohead)' : a.style === 'equal' ? '' : 'url(#vc-head)';

        if (a.style === 'Rightarrow' || a.style === 'equal') {
          const off = 2.5;
          html += `<path d="M ${sx + nx * off} ${sy + ny * off} Q ${cx + nx * off} ${cy + ny * off} ${ex + nx * off} ${ey + ny * off}" fill="none" stroke="#0f172a" stroke-width="1.5" />`;
          html += `<path d="M ${sx - nx * off} ${sy - ny * off} Q ${cx - nx * off} ${cy - ny * off} ${ex - nx * off} ${ey - ny * off}" fill="none" stroke="#0f172a" stroke-width="1.5" ${a.style === 'Rightarrow' ? 'marker-end="url(#vc-head)"' : ''} />`;
        } else {
          html += `<path d="M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}" fill="none" stroke="#0f172a" stroke-width="1.8" ${dash} marker-end="${markerEnd}" />`;
        }

        if (a.label) {
          const side = a.swap ? -16 : 16;
          const lx = (sx + 2 * cx + ex) / 4 + nx * side;
          const ly = (sy + 2 * cy + ey) / 4 + ny * side + 4;
          html += `<text x="${lx}" y="${ly}" text-anchor="middle" font-size="13" font-style="italic" font-family="Georgia,serif" fill="#1e3a8a">${a.label}</text>`;
        }
      }

      for (const o of diag.objects) {
        const { x, y } = objPos(o);
        const isSel = o.id === selectedObjId || o.id === arrowStartObjId;
        html += `
          <g class="vc-obj" data-oid="${o.id}" style="cursor:pointer;">
            <rect x="${x - 32}" y="${y - 18}" width="64" height="36" rx="6" fill="${isSel ? '#dbeafe' : '#ffffff'}" stroke="${isSel ? '#0284c7' : '#334155'}" stroke-width="${isSel ? 2.5 : 1.5}" />
            <text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="700" font-family="Georgia,serif" fill="#0f172a">${o.label}</text>
          </g>`;
      }

      svg.innerHTML = html;

      svg.querySelectorAll('.vc-slot').forEach((el) => {
        el.onclick = () => {
          if (mode !== 'select') return;
          const r = Number(el.dataset.r);
          const c = Number(el.dataset.c);
          if (diag.objects.some((o) => o.row === r && o.col === c)) return;
          const newObj = { id: `o-${Date.now()}`, row: r, col: c, label: `X_${diag.objects.length + 1}` };
          diag.objects.push(newObj);
          selectedObjId = newObj.id;
          draw();
          notify();
        };
      });

      svg.querySelectorAll('.vc-obj').forEach((el) => {
        el.onclick = (ev) => {
          ev.stopPropagation();
          const oid = el.dataset.oid;
          if (mode === 'add-arrow') {
            if (!arrowStartObjId) {
              arrowStartObjId = oid;
              draw();
            } else if (arrowStartObjId !== oid) {
              diag.arrows.push({
                id: `a-${Date.now()}`,
                from: arrowStartObjId,
                to: oid,
                label: 'f',
                style: 'arrow',
                swap: false,
                bend: 0
              });
              arrowStartObjId = null;
              draw();
              notify();
            }
          } else {
            selectedObjId = oid;
            draw();
          }
        };
      });
    }

    function renderInspector() {
      const host = container.querySelector('#vc-inspector');
      const obj = diag.objects.find((o) => o.id === selectedObjId);
      if (!obj) {
        host.innerHTML = `<div style="font-size:12px;color:var(--muted);">Select an object on the diagram to rename or delete it.</div>`;
        return;
      }
      host.innerHTML = `
        <div class="card" style="padding:8px 10px;margin-bottom:0;">
          <div class="row" style="justify-content:space-between;">
            <label style="font-size:12px;flex:1;">Selected Object Label (LaTeX):
              <input id="vc-obj-lbl" value="${obj.label.replace(/"/g, '"')}" style="width:160px;font-weight:700;" />
            </label>
            <button type="button" class="btn danger" id="vc-obj-del" style="padding:3px 8px;font-size:11px;">Delete Object</button>
          </div>
        </div>
      `;
      host.querySelector('#vc-obj-lbl').oninput = (e) => {
        obj.label = e.target.value;
        const tt = getTT();
        container.querySelector('#vc-tikz-in').value =
          codeTab === 'python' ? diagramToPython(diag) : codeTab === 'tt-latex' ? tt.toLatex(diag.typeTheory) : diagramToTikzCd(diag);
        renderSvg(
          Math.max(380, 150 + (diag.cols - 1) * 140),
          Math.max(260, 120 + (diag.rows - 1) * 110),
          140, 110, 75, 60
        );
        notify();
      };
      host.querySelector('#vc-obj-del').onclick = () => {
        diag.objects = diag.objects.filter((o) => o.id !== obj.id);
        diag.arrows = diag.arrows.filter((a) => a.from !== obj.id && a.to !== obj.id);
        selectedObjId = null;
        draw();
        notify();
      };
    }

    function renderArrowsList() {
      const host = container.querySelector('#vc-arrows-list');
      const objById = new Map(diag.objects.map((o) => [o.id, o]));
      if (!diag.arrows.length) {
        host.innerHTML = `<p style="color:var(--muted);font-size:12px;">No morphisms yet. Click <strong>Draw Morphism / Functor</strong> and click two objects.</p>`;
        return;
      }
      host.innerHTML = diag.arrows
        .map((a, idx) => {
          const f = objById.get(a.from)?.label || '?';
          const t = objById.get(a.to)?.label || '?';
          return `
            <div class="card" style="padding:7px 9px;margin-bottom:6px;">
              <div class="row" style="justify-content:space-between;gap:5px;">
                <span class="mono" style="font-size:11.5px;font-weight:700;">${f} → ${t}</span>
                <input class="vc-albl" data-i="${idx}" value="${(a.label || '').replace(/"/g, '"')}" style="width:70px;padding:2px 5px;" placeholder="Label" />
                <select class="vc-astyle" data-i="${idx}" style="font-size:11px;padding:2px 4px;">
                  ${['arrow', 'Rightarrow', 'dashed', 'hook', 'two heads', 'tail', 'maps to', 'equal', 'phantom']
                    .map((st) => `<option value="${st}" ${a.style === st ? 'selected' : ''}>${st}</option>`)
                    .join('')}
                </select>
                <label style="font-size:11px;"><input type="checkbox" class="vc-aswap" data-i="${idx}" ${a.swap ? 'checked' : ''} /> Swap</label>
                <input class="vc-abend" data-i="${idx}" type="number" min="-60" max="60" value="${a.bend || 0}" style="width:48px;padding:2px 4px;" title="Bend angle" />
                <button type="button" class="btn danger vc-adel" data-i="${idx}" style="padding:1px 6px;font-size:10.5px;">×</button>
              </div>
            </div>`;
        })
        .join('');

      host.querySelectorAll('.vc-albl').forEach((el) => (el.oninput = () => { diag.arrows[Number(el.dataset.i)].label = el.value; draw(); notify(); }));
      host.querySelectorAll('.vc-astyle').forEach((el) => (el.onchange = () => { diag.arrows[Number(el.dataset.i)].style = el.value; draw(); notify(); }));
      host.querySelectorAll('.vc-aswap').forEach((el) => (el.onchange = () => { diag.arrows[Number(el.dataset.i)].swap = el.checked; draw(); notify(); }));
      host.querySelectorAll('.vc-abend').forEach((el) => (el.oninput = () => { diag.arrows[Number(el.dataset.i)].bend = Number(el.value) || 0; draw(); notify(); }));
      host.querySelectorAll('.vc-adel').forEach((b) => (b.onclick = () => { diag.arrows.splice(Number(b.dataset.i), 1); draw(); notify(); }));
    }

    function wireEvents() {
      const tt = getTT();
      container.querySelector('#vc-preset').onchange = (e) => {
        const p = PRESETS[e.target.value];
        if (!p) return;
        diag = JSON.parse(JSON.stringify(p.data));
        selectedObjId = null;
        arrowStartObjId = null;
        draw();
        notify();
      };
      container.querySelector('#vc-mode-sel').onclick = () => { mode = 'select'; arrowStartObjId = null; draw(); };
      container.querySelector('#vc-mode-arr').onclick = () => { mode = 'add-arrow'; arrowStartObjId = null; draw(); };
      container.querySelector('#vc-rows').onchange = (e) => { diag.rows = Math.max(1, Math.min(6, Number(e.target.value) || 2)); draw(); notify(); };
      container.querySelector('#vc-cols').onchange = (e) => { diag.cols = Math.max(1, Math.min(6, Number(e.target.value) || 2)); draw(); notify(); };

      container.querySelector('#vc-tab-tikz').onclick = () => { codeTab = 'tikz'; draw(); };
      container.querySelector('#vc-tab-tttex').onclick = () => { codeTab = 'tt-latex'; draw(); };
      container.querySelector('#vc-tab-py').onclick = () => { codeTab = 'python'; draw(); };

      container.querySelector('#vc-tt-tpl').onchange = (e) => {
        const tpl = tt.TYPE_TEMPLATES?.[e.target.value];
        if (!tpl) return;
        diag.typeTheory = { context: tpl.context, term: tpl.term, typeExpr: tpl.typeExpr };
        draw();
        notify();
      };
      container.querySelector('#vc-tt-ctx').oninput = (e) => { diag.typeTheory.context = e.target.value; notify(); };
      container.querySelector('#vc-tt-term').oninput = (e) => { diag.typeTheory.term = e.target.value; notify(); };
      container.querySelector('#vc-tt-type').oninput = (e) => { diag.typeTheory.typeExpr = e.target.value; notify(); };

      container.querySelector('#vc-parse-tikz').onclick = () => {
        const raw = container.querySelector('#vc-tikz-in').value;
        if (codeTab === 'tikz') {
          diag = parseTikzCdToDiagram(raw, diag);
          selectedObjId = null;
          arrowStartObjId = null;
        } else {
          diag.typeTheory = tt.parseFromLatexOrPython(raw, diag.typeTheory);
        }
        draw();
        notify();
      };

      container.querySelector('#vc-copy-tikz').onclick = () => navigator.clipboard?.writeText(container.querySelector('#vc-tikz-in').value);
      container.querySelector('#vc-export-tex').onclick = () => {
        if (codeTab === 'python') {
          window.typologyDesktop?.exportFile?.({ defaultName: 'category_type_theory.py', content: diagramToPython(diag), isBase64: false });
          return;
        }
        const doc = `\\documentclass{article}\n\\usepackage{amsmath,amssymb,tikz-cd}\n\\begin{document}\n\\[\n${diagramToTikzCd(diag)}\n\\]\n\\[\n${tt.toLatex(diag.typeTheory)}\n\\]\n\\end{document}\n`;
        window.typologyDesktop?.exportFile?.({ defaultName: 'category_diagram.tex', content: doc, isBase64: false });
      };
    }

    draw();
  }

  return { render, createDefaultDiagram, diagramToTikzCd, parseTikzCdToDiagram };
})();
```[cite: 7]