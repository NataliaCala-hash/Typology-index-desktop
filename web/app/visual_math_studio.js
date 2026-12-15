// web/app/visual_math_studio.js
// Visual Math Function & Expression Creator with Bidirectional Visual Model <-> LaTeX Sync,
// Live KaTeX Preview, and Interactive 2D Function Plotter.
window.VisualMathStudio = (() => {
  let katexPromise = null;

  function ensureKaTeX() {
    if (window.katex) return Promise.resolve(window.katex);
    if (katexPromise) return katexPromise;
    katexPromise = new Promise((resolve) => {
      if (!document.getElementById('katex-css-cdn')) {
        const link = document.createElement('link');
        link.id = 'katex-css-cdn';
        link.rel = 'stylesheet';
        link.href = 'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css';
        document.head.appendChild(link);
      }
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.js';
      script.onload = () => resolve(window.katex);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
    return katexPromise;
  }

  // ==================== DEFAULT MODEL & TEMPLATES ====================
  function createDefaultModel() {
    return {
      fnName: 'f',
      fnVar: 'x',
      includeSignature: true,
      plotMinX: -6,
      plotMaxX: 6,
      plotMinY: -4,
      plotMaxY: 4,
      blocks: [
        { id: 'b1', type: 'frac', num: '1', den: '\\sqrt{2\\pi\\sigma^2}' },
        { id: 'b2', type: 'power', base: 'e', exp: '-\\frac{(x-\\mu)^2}{2\\sigma^2}' }
      ]
    };
  }

  const TEMPLATES = {
    gaussian: {
      label: 'Gaussian PDF',
      fnName: 'f', fnVar: 'x', includeSignature: true,
      blocks: [
        { id: 't1', type: 'frac', num: '1', den: '\\sqrt{2\\pi\\sigma^2}' },
        { id: 't2', type: 'power', base: 'e', exp: '-\\frac{(x-\\mu)^2}{2\\sigma^2}' }
      ]
    },
    sigmoid: {
      label: 'Logistic Sigmoid',
      fnName: '\\sigma', fnVar: 'x', includeSignature: true,
      blocks: [
        { id: 't1', type: 'frac', num: '1', den: '1 + e^{-x}' }
      ]
    },
    fourier: {
      label: 'Fourier Transform',
      fnName: '\\hat{f}', fnVar: '\\xi', includeSignature: true,
      blocks: [
        { id: 't1', type: 'integral', lower: '-\\infty', upper: '\\infty', body: 'f(x) e^{-2\\pi i x \\xi}', diff: 'x' }
      ]
    },
    wave: {
      label: 'Damped Sine Wave (Plottable)',
      fnName: 'f', fnVar: 'x', includeSignature: true,
      blocks: [
        { id: 't1', type: 'power', base: 'e', exp: '-0.2x^2' },
        { id: 't2', type: 'op', value: '\\cdot' },
        { id: 't3', type: 'raw', value: '\\sin(2x)' }
      ]
    },
    softmax: {
      label: 'Softmax',
      fnName: '\\text{softmax}', fnVar: 'z_i', includeSignature: true,
      blocks: [
        { id: 't1', type: 'frac', num: 'e^{z_i}', den: '\\sum_{j=1}^{K} e^{z_j}' }
      ]
    },
    piecewise: {
      label: 'Piecewise ReLU',
      fnName: '\\text{ReLU}', fnVar: 'x', includeSignature: true,
      blocks: [
        { id: 't1', type: 'cases', rows: [{ expr: 'x', cond: 'x > 0' }, { expr: '0', cond: 'x \\le 0' }] }
      ]
    }
  };

  // ==================== MODEL -> LATEX SERIALIZER ====================
  function blockToLatex(b) {
    switch (b.type) {
      case 'frac': return `\\frac{${b.num || 'a'}}{${b.den || 'b'}}`;
      case 'power': return `{${b.base || 'x'}}^{${b.exp || '2'}}`;
      case 'sub': return `{${b.base || 'x'}}_{${b.sub || 'i'}}`;
      case 'sqrt': return b.index ? `\\sqrt[${b.index}]{${b.body || 'x'}}` : `\\sqrt{${b.body || 'x'}}`;
      case 'integral': return `\\int_{${b.lower || 'a'}}^{${b.upper || 'b'}} ${b.body || 'f(x)'}\\,d${b.diff || 'x'}`;
      case 'sum': return `\\sum_{${b.lower || 'i=1'}}^{${b.upper || 'n'}} ${b.body || 'a_i'}`;
      case 'prod': return `\\prod_{${b.lower || 'i=1'}}^{${b.upper || 'n'}} ${b.body || 'a_i'}`;
      case 'limit': return `\\lim_{${b.var || 'x'} \\to ${b.to || '\\infty'}} ${b.body || 'f(x)'}`;
      case 'deriv': return `\\frac{d${b.body ? `(${b.body})` : ''}}{d${b.var || 'x'}}`;
      case 'partial': return `\\frac{\\partial ${b.body || 'f'}}{\\partial ${b.var || 'x'}}`;
      case 'cases': {
        const rows = (b.rows || []).map((r) => `${r.expr || '0'} & \\text{if } ${r.cond || 'x > 0'}`).join(' \\\\ ');
        return `\\begin{cases} ${rows} \\end{cases}`;
      }
      case 'op': return b.value || '+';
      case 'raw':
      default: return b.value || '';
    }
  }

  function modelToLatex(model) {
    const rhs = (model.blocks || []).map(blockToLatex).filter(Boolean).join(' ');
    if (model.includeSignature && model.fnName) {
      return `${model.fnName}(${model.fnVar || 'x'}) = ${rhs}`;
    }
    return rhs;
  }

  // ==================== LATEX -> MODEL PARSER (BIDIRECTIONAL) ====================
  function readBalancedGroup(str, startIdx, openCh = '{', closeCh = '}') {
    if (str[startIdx] !== openCh) return null;
    let depth = 0;
    for (let i = startIdx; i < str.length; i++) {
      if (str[i] === openCh && str[i - 1] !== '\\') depth++;
      else if (str[i] === closeCh && str[i - 1] !== '\\') {
        depth--;
        if (depth === 0) {
          return { content: str.slice(startIdx + 1, i), nextIdx: i + 1 };
        }
      }
    }
    return { content: str.slice(startIdx + 1), nextIdx: str.length };
  }

  function parseLatexToModel(latex, currentModel) {
    const out = {
      ...currentModel,
      blocks: []
    };
    let s = String(latex || '').trim().replace(/^\$\$|\$\$$/g, '').trim();

    // Detect function signature like f(x) = ... or \sigma(z_i) = ...
    const sigMatch = s.match(/^([\\a-zA-Z0-9_{}^]+)\s*\(([^()]+)\)\s*=\s*([\s\S]*)$/);
    if (sigMatch) {
      out.includeSignature = true;
      out.fnName = sigMatch[1].trim();
      out.fnVar = sigMatch[2].trim();
      s = sigMatch[3].trim();
    } else {
      out.includeSignature = false;
    }

    let i = 0;
    let rawBuf = '';
    const flushRaw = () => {
      const t = rawBuf.trim();
      if (t) out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'raw', value: t });
      rawBuf = '';
    };

    while (i < s.length) {
      if (s.startsWith('\\frac', i)) {
        flushRaw();
        let cur = i + 5;
        while (s[cur] === ' ') cur++;
        const g1 = readBalancedGroup(s, cur);
        if (g1) {
          cur = g1.nextIdx;
          while (s[cur] === ' ') cur++;
          const g2 = readBalancedGroup(s, cur);
          if (g2) {
            out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'frac', num: g1.content.trim(), den: g2.content.trim() });
            i = g2.nextIdx;
            continue;
          }
        }
      }

      if (s.startsWith('\\sqrt', i)) {
        flushRaw();
        let cur = i + 5;
        let index = '';
        if (s[cur] === '[') {
          const gi = readBalancedGroup(s, cur, '[', ']');
          if (gi) { index = gi.content.trim(); cur = gi.nextIdx; }
        }
        while (s[cur] === ' ') cur++;
        const gb = readBalancedGroup(s, cur);
        if (gb) {
          out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'sqrt', index, body: gb.content.trim() });
          i = gb.nextIdx;
          continue;
        }
      }

      if (s.startsWith('\\int', i) || s.startsWith('\\sum', i) || s.startsWith('\\prod', i)) {
        flushRaw();
        const isInt = s.startsWith('\\int', i);
        const isSum = s.startsWith('\\sum', i);
        let cur = i + (isInt ? 4 : isSum ? 4 : 5);
        let lower = '', upper = '';
        for (let k = 0; k < 2; k++) {
          while (s[cur] === ' ') cur++;
          if (s[cur] === '_') {
            cur++;
            const g = readBalancedGroup(s, cur);
            if (g) { lower = g.content.trim(); cur = g.nextIdx; }
          } else if (s[cur] === '^') {
            cur++;
            const g = readBalancedGroup(s, cur);
            if (g) { upper = g.content.trim(); cur = g.nextIdx; }
          }
        }
        const rest = s.slice(cur).trim();
        if (isInt) {
          const dm = rest.match(/^([\s\S]*?)(?:\\,)?\s*d([a-zA-Z])$/);
          out.blocks.push({
            id: `b-${Date.now()}-${out.blocks.length}`,
            type: 'integral',
            lower, upper,
            body: dm ? dm[1].trim() : rest,
            diff: dm ? dm[2] : 'x'
          });
        } else {
          out.blocks.push({
            id: `b-${Date.now()}-${out.blocks.length}`,
            type: isSum ? 'sum' : 'prod',
            lower, upper,
            body: rest
          });
        }
        i = s.length;
        continue;
      }

      if (s.startsWith('\\lim', i)) {
        flushRaw();
        let cur = i + 4;
        let v = 'x', to = '\\infty';
        while (s[cur] === ' ') cur++;
        if (s[cur] === '_') {
          const g = readBalancedGroup(s, cur + 1);
          if (g) {
            const parts = g.content.split(/\\to|->/);
            v = (parts[0] || 'x').trim();
            to = (parts[1] || '\\infty').trim();
            cur = g.nextIdx;
          }
        }
        out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'limit', var: v, to, body: s.slice(cur).trim() });
        i = s.length;
        continue;
      }

      if (s.startsWith('\\begin{cases}', i)) {
        flushRaw();
        const endIdx = s.indexOf('\\end{cases}', i);
        const inner = endIdx >= 0 ? s.slice(i + 13, endIdx) : s.slice(i + 13);
        const rows = inner.split('\\\\').map((r) => {
          const [expr, cond] = r.split('&');
          return {
            expr: (expr || '').trim(),
            cond: (cond || '').replace(/\\text\{if\s*\}/i, '').trim()
          };
        }).filter((r) => r.expr || r.cond);
        out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'cases', rows });
        i = endIdx >= 0 ? endIdx + 11 : s.length;
        continue;
      }

      if ((s[i] === '+' || s[i] === '-' || s[i] === '=') && rawBuf.trim() !== '') {
        flushRaw();
        out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'op', value: s[i] });
        i++;
        continue;
      }

      if (s.startsWith('\\cdot', i) || s.startsWith('\\times', i)) {
        const op = s.startsWith('\\cdot', i) ? '\\cdot' : '\\times';
        flushRaw();
        out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'op', value: op });
        i += op.length;
        continue;
      }

      rawBuf += s[i];
      i++;
    }
    flushRaw();
    return out;
  }

  // ==================== SAFE 1D FUNCTION EVALUATOR FOR PLOTTER ====================
  function latexToJsExpr(latex) {
    let s = String(latex || '').trim();
    const eqIdx = s.indexOf('=');
    if (eqIdx >= 0) s = s.slice(eqIdx + 1).trim();

    // Recursively convert \frac{a}{b} -> ((a)/(b))
    for (let pass = 0; pass < 6; pass++) {
      const idx = s.indexOf('\\frac');
      if (idx < 0) break;
      let cur = idx + 5;
      while (s[cur] === ' ') cur++;
      const g1 = readBalancedGroup(s, cur);
      if (!g1) break;
      cur = g1.nextIdx;
      while (s[cur] === ' ') cur++;
      const g2 = readBalancedGroup(s, cur);
      if (!g2) break;
      s = s.slice(0, idx) + `((${g1.content})/(${g2.content}))` + s.slice(g2.nextIdx);
    }

    s = s
      .replace(/\\sqrt\{([^}]+)\}/g, 'Math.sqrt($1)')
      .replace(/\\sin/g, 'Math.sin')
      .replace(/\\cos/g, 'Math.cos')
      .replace(/\\tan/g, 'Math.tan')
      .replace(/\\ln/g, 'Math.log')
      .replace(/\\log/g, 'Math.log10')
      .replace(/\\exp/g, 'Math.exp')
      .replace(/\\pi/g, 'Math.PI')
      .replace(/\\cdot/g, '*')
      .replace(/\\times/g, '*')
      .replace(/\\sigma/g, '1')
      .replace(/\\mu/g, '0')
      .replace(/\be\^\{([^}]+)\}/g, 'Math.exp($1)')
      .replace(/\be\^([a-zA-Z0-9_-]+)/g, 'Math.exp($1)')
      .replace(/\^\{([^}]+)\}/g, '**($1)')
      .replace(/\^([0-9.]+)/g, '**$1')
      .replace(/[{}]/g, '')
      .replace(/(\d)([a-zA-Z(])/g, '$1*$2')
      .replace(/(\))([a-zA-Z0-9(])/g, '$1*$2');

    return s;
  }

  function drawPlot(canvas, model, latexStr) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const xMin = Number(model.plotMinX ?? -6);
    const xMax = Number(model.plotMaxX ?? 6);
    const yMin = Number(model.plotMinY ?? -4);
    const yMax = Number(model.plotMaxY ?? 4);
    const toPx = (x) => ((x - xMin) / (xMax - xMin)) * W;
    const toPy = (y) => H - ((y - yMin) / (yMax - yMin)) * H;

    // Grid
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x++) {
      ctx.beginPath(); ctx.moveTo(toPx(x), 0); ctx.lineTo(toPx(x), H); ctx.stroke();
    }
    for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y++) {
      ctx.beginPath(); ctx.moveTo(0, toPy(y)); ctx.lineTo(W, toPy(y)); ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.5;
    if (yMin <= 0 && yMax >= 0) {
      ctx.beginPath(); ctx.moveTo(0, toPy(0)); ctx.lineTo(W, toPy(0)); ctx.stroke();
    }
    if (xMin <= 0 && xMax >= 0) {
      ctx.beginPath(); ctx.moveTo(toPx(0), 0); ctx.lineTo(toPx(0), H); ctx.stroke();
    }

    const jsExpr = latexToJsExpr(latexStr);
    let fn = null;
    try {
      fn = new Function('x', `return (${jsExpr});`);
      fn(0);
    } catch {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px Tahoma, sans-serif';
      ctx.fillText('Symbolic expression (non-plottable or multi-variable)', 12, 22);
      return;
    }

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let started = false;
    for (let px = 0; px <= W; px++) {
      const x = xMin + (px / W) * (xMax - xMin);
      let y;
      try { y = fn(x); } catch { y = NaN; }
      if (!Number.isFinite(y) || Math.abs(y) > 1e5) { started = false; continue; }
      const py = toPy(y);
      if (!started) { ctx.moveTo(px, py); started = true; }
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // ==================== MAIN RENDERER ====================
  function render(container, initialModel, onChange) {
    let model = initialModel || createDefaultModel();
    let latexText = modelToLatex(model);

    const notify = () => {
      if (typeof onChange === 'function') onChange(model, latexText);
    };

    function draw() {
      container.innerHTML = `
        <div class="card" style="border-left:4px solid #0284c7;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">∑ Visual Math Function Creator (Bidirectional Visual ↔ LaTeX)</h3>
            <div class="row">
              <select id="vm-tpl">
                <option value="">Load Math Template...</option>
                ${Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join('')}
              </select>
              <button type="button" class="btn secondary" id="vm-copy-tex">Copy LaTeX</button>
              <button type="button" class="btn ghost" id="vm-export-tex">Export .tex</button>
            </div>
          </div>

          <!-- Function Signature Bar -->
          <div class="row" style="margin-bottom:10px;padding:8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:6px;">
            <label style="font-size:12px;"><input type="checkbox" id="vm-inc-sig" ${model.includeSignature ? 'checked' : ''} /> Function Signature:</label>
            <input id="vm-fn-name" value="${(model.fnName || '').replace(/"/g, '"')}" style="width:80px;font-weight:700;" placeholder="f" />
            <span>(</span>
            <input id="vm-fn-var" value="${(model.fnVar || '').replace(/"/g, '"')}" style="width:70px;" placeholder="x" />
            <span>) =</span>
            <div class="row" style="margin-left:auto;gap:5px;">
              <button type="button" class="btn ghost vm-add-blk" data-btype="frac" style="padding:3px 8px;font-size:11.5px;">+ Fraction</button>
              <button type="button" class="btn ghost vm-add-blk" data-btype="power" style="padding:3px 8px;font-size:11.5px;">+ Power</button>
              <button type="button" class="btn ghost vm-add-blk" data-btype="sqrt" style="padding:3px 8px;font-size:11.5px;">+ Root</button>
              <button type="button" class="btn ghost vm-add-blk" data-btype="integral" style="padding:3px 8px;font-size:11.5px;">+ Integral</button>
              <button type="button" class="btn ghost vm-add-blk" data-btype="sum" style="padding:3px 8px;font-size:11.5px;">+ Sum</button>
              <button type="button" class="btn ghost vm-add-blk" data-btype="limit" style="padding:3px 8px;font-size:11.5px;">+ Limit</button>
              <button type="button" class="btn ghost vm-add-blk" data-btype="cases" style="padding:3px 8px;font-size:11.5px;">+ Piecewise</button>
              <button type="button" class="btn ghost vm-add-blk" data-btype="op" style="padding:3px 8px;font-size:11.5px;">+ Op</button>
              <button type="button" class="btn ghost vm-add-blk" data-btype="raw" style="padding:3px 8px;font-size:11.5px;">+ Term</button>
            </div>
          </div>

          <div class="grid-2" style="align-items:start;">
            <!-- Left: Visual Block Model Builder -->
            <div>
              <h4 style="margin:0 0 6px 0;">Visual Function Blocks (${model.blocks.length})</h4>
              <div id="vm-blocks-host" style="max-height:420px;overflow:auto;"></div>
            </div>

            <!-- Right: Live KaTeX Preview, Bidirectional LaTeX Editor & 2D Plotter -->
            <div>
              <h4 style="margin:0 0 6px 0;">Live Rendered Equation</h4>
              <div id="vm-katex-out" style="min-height:68px;padding:14px;background:#ffffff;color:#0f172a;border:1px solid var(--card-border);border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:18px;margin-bottom:10px;overflow:auto;"></div>

              <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                <strong style="font-size:12px;">Bidirectional LaTeX Code (Edit directly to update visual blocks)</strong>
                <button type="button" class="btn" id="vm-parse-latex" style="padding:3px 9px;font-size:11px;">⇄ Sync LaTeX → Visual</button>
              </div>
              <textarea id="vm-latex-in" class="mono" rows="4" style="width:100%;margin-bottom:10px;">${latexText}</textarea>

              <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                <strong style="font-size:12px;">2D Function Plotter (f(x))</strong>
                <div class="row" style="gap:4px;font-size:11px;">
                  x: <input id="vm-xmin" type="number" value="${model.plotMinX ?? -6}" style="width:48px;padding:2px 4px;" /> to
                  <input id="vm-xmax" type="number" value="${model.plotMaxX ?? 6}" style="width:48px;padding:2px 4px;" />
                </div>
              </div>
              <canvas id="vm-plot-canvas" width="440" height="190" style="width:100%;border:1px solid var(--card-border);border-radius:6px;background:#ffffff;"></canvas>
            </div>
          </div>
        </div>
      `;

      renderBlocks();
      refreshPreviewAndPlot();
      wireEvents();
    }

    function renderBlocks() {
      const host = container.querySelector('#vm-blocks-host');
      if (!model.blocks.length) {
        host.innerHTML = `<p style="color:var(--muted);font-size:12px;">Add a block above or type LaTeX on the right and click Sync.</p>`;
        return;
      }

      host.innerHTML = model.blocks
        .map((b, idx) => {
          let fields = '';
          if (b.type === 'frac') {
            fields = `
              <div class="grid-2">
                <label style="font-size:11px;">Numerator <input class="vm-f" data-i="${idx}" data-k="num" value="${(b.num || '').replace(/"/g, '"')}" style="width:100%;" /></label>
                <label style="font-size:11px;">Denominator <input class="vm-f" data-i="${idx}" data-k="den" value="${(b.den || '').replace(/"/g, '"')}" style="width:100%;" /></label>
              </div>`;
          } else if (b.type === 'power') {
            fields = `
              <div class="grid-2">
                <label style="font-size:11px;">Base <input class="vm-f" data-i="${idx}" data-k="base" value="${(b.base || '').replace(/"/g, '"')}" style="width:100%;" /></label>
                <label style="font-size:11px;">Exponent <input class="vm-f" data-i="${idx}" data-k="exp" value="${(b.exp || '').replace(/"/g, '"')}" style="width:100%;" /></label>
              </div>`;
          } else if (b.type === 'sqrt') {
            fields = `
              <div class="grid-2">
                <label style="font-size:11px;">Index (optional) <input class="vm-f" data-i="${idx}" data-k="index" value="${(b.index || '').replace(/"/g, '"')}" style="width:100%;" /></label>
                <label style="font-size:11px;">Radicand <input class="vm-f" data-i="${idx}" data-k="body" value="${(b.body || '').replace(/"/g, '"')}" style="width:100%;" /></label>
              </div>`;
          } else if (b.type === 'integral' || b.type === 'sum' || b.type === 'prod') {
            fields = `
              <div class="grid-3">
                <label style="font-size:11px;">Lower <input class="vm-f" data-i="${idx}" data-k="lower" value="${(b.lower || '').replace(/"/g, '"')}" style="width:100%;" /></label>
                <label style="font-size:11px;">Upper <input class="vm-f" data-i="${idx}" data-k="upper" value="${(b.upper || '').replace(/"/g, '"')}" style="width:100%;" /></label>
                <label style="font-size:11px;">Body <input class="vm-f" data-i="${idx}" data-k="body" value="${(b.body || '').replace(/"/g, '"')}" style="width:100%;" /></label>
              </div>`;
          } else if (b.type === 'limit') {
            fields = `
              <div class="grid-3">
                <label style="font-size:11px;">Var <input class="vm-f" data-i="${idx}" data-k="var" value="${(b.var || '').replace(/"/g, '"')}" style="width:100%;" /></label>
                <label style="font-size:11px;">Approaches <input class="vm-f" data-i="${idx}" data-k="to" value="${(b.to || '').replace(/"/g, '"')}" style="width:100%;" /></label>
                <label style="font-size:11px;">Expression <input class="vm-f" data-i="${idx}" data-k="body" value="${(b.body || '').replace(/"/g, '"')}" style="width:100%;" /></label>
              </div>`;
          } else if (b.type === 'cases') {
            fields = (b.rows || [])
              .map(
                (r, rIdx) => `
              <div class="grid-2" style="margin-bottom:4px;">
                <input class="vm-case-expr" data-i="${idx}" data-r="${rIdx}" value="${(r.expr || '').replace(/"/g, '"')}" placeholder="Value" />
                <input class="vm-case-cond" data-i="${idx}" data-r="${rIdx}" value="${(r.cond || '').replace(/"/g, '"')}" placeholder="Condition (e.g., x > 0)" />
              </div>`
              )
              .join('');
          } else {
            fields = `<input class="vm-f mono" data-i="${idx}" data-k="value" value="${(b.value || '').replace(/"/g, '"')}" style="width:100%;" placeholder="LaTeX term or operator" />`;
          }

          return `
            <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:3px solid #38bdf8;">
              <div class="row" style="justify-content:space-between;margin-bottom:5px;">
                <span class="pill">${b.type.toUpperCase()}</span>
                <div class="row" style="gap:4px;">
                  ${idx > 0 ? `<button type="button" class="btn ghost vm-up" data-i="${idx}" style="padding:1px 6px;font-size:10.5px;">↑</button>` : ''}
                  ${idx < model.blocks.length - 1 ? `<button type="button" class="btn ghost vm-dn" data-i="${idx}" style="padding:1px 6px;font-size:10.5px;">↓</button>` : ''}
                  <button type="button" class="btn danger vm-del" data-i="${idx}" style="padding:1px 6px;font-size:10.5px;">×</button>
                </div>
              </div>
              ${fields}
            </div>`;
        })
        .join('');

      host.querySelectorAll('.vm-f').forEach((inp) => {
        inp.oninput = () => {
          model.blocks[Number(inp.dataset.i)][inp.dataset.k] = inp.value;
          latexText = modelToLatex(model);
          container.querySelector('#vm-latex-in').value = latexText;
          refreshPreviewAndPlot();
          notify();
        };
      });
      host.querySelectorAll('.vm-case-expr').forEach((inp) => {
        inp.oninput = () => {
          model.blocks[Number(inp.dataset.i)].rows[Number(inp.dataset.r)].expr = inp.value;
          latexText = modelToLatex(model);
          container.querySelector('#vm-latex-in').value = latexText;
          refreshPreviewAndPlot();
          notify();
        };
      });
      host.querySelectorAll('.vm-case-cond').forEach((inp) => {
        inp.oninput = () => {
          model.blocks[Number(inp.dataset.i)].rows[Number(inp.dataset.r)].cond = inp.value;
          latexText = modelToLatex(model);
          container.querySelector('#vm-latex-in').value = latexText;
          refreshPreviewAndPlot();
          notify();
        };
      });
      host.querySelectorAll('.vm-up').forEach((b) => (b.onclick = () => {
        const i = Number(b.dataset.i);
        [model.blocks[i - 1], model.blocks[i]] = [model.blocks[i], model.blocks[i - 1]];
        latexText = modelToLatex(model);
        draw();
        notify();
      }));
      host.querySelectorAll('.vm-dn').forEach((b) => (b.onclick = () => {
        const i = Number(b.dataset.i);
        [model.blocks[i + 1], model.blocks[i]] = [model.blocks[i], model.blocks[i + 1]];
        latexText = modelToLatex(model);
        draw();
        notify();
      }));
      host.querySelectorAll('.vm-del').forEach((b) => (b.onclick = () => {
        model.blocks.splice(Number(b.dataset.i), 1);
        latexText = modelToLatex(model);
        draw();
        notify();
      }));
    }

    async function refreshPreviewAndPlot() {
      const kOut = container.querySelector('#vm-katex-out');
      const katexLib = await ensureKaTeX();
      if (katexLib && kOut) {
        try {
          katexLib.render(latexText || 'f(x)', kOut, { displayMode: true, throwOnError: false });
        } catch {
          kOut.textContent = latexText;
        }
      } else if (kOut) {
        kOut.textContent = latexText;
      }

      const plotCanvas = container.querySelector('#vm-plot-canvas');
      if (plotCanvas) drawPlot(plotCanvas, model, latexText);
    }

    function wireEvents() {
      container.querySelector('#vm-tpl').onchange = (e) => {
        const tpl = TEMPLATES[e.target.value];
        if (!tpl) return;
        model = {
          ...model,
          fnName: tpl.fnName,
          fnVar: tpl.fnVar,
          includeSignature: tpl.includeSignature,
          blocks: JSON.parse(JSON.stringify(tpl.blocks))
        };
        latexText = modelToLatex(model);
        draw();
        notify();
      };

      container.querySelector('#vm-inc-sig').onchange = (e) => {
        model.includeSignature = e.target.checked;
        latexText = modelToLatex(model);
        container.querySelector('#vm-latex-in').value = latexText;
        refreshPreviewAndPlot();
        notify();
      };
      container.querySelector('#vm-fn-name').oninput = (e) => {
        model.fnName = e.target.value;
        latexText = modelToLatex(model);
        container.querySelector('#vm-latex-in').value = latexText;
        refreshPreviewAndPlot();
        notify();
      };
      container.querySelector('#vm-fn-var').oninput = (e) => {
        model.fnVar = e.target.value;
        latexText = modelToLatex(model);
        container.querySelector('#vm-latex-in').value = latexText;
        refreshPreviewAndPlot();
        notify();
      };

      container.querySelectorAll('.vm-add-blk').forEach((btn) => {
        btn.onclick = () => {
          const t = btn.dataset.btype;
          const id = `b-${Date.now()}`;
          const defaults = {
            frac: { id, type: 'frac', num: 'a', den: 'b' },
            power: { id, type: 'power', base: 'x', exp: '2' },
            sqrt: { id, type: 'sqrt', index: '', body: 'x' },
            integral: { id, type: 'integral', lower: '0', upper: '\\infty', body: 'f(x)', diff: 'x' },
            sum: { id, type: 'sum', lower: 'i=1', upper: 'n', body: 'x_i' },
            limit: { id, type: 'limit', var: 'x', to: '0', body: 'f(x)' },
            cases: { id, type: 'cases', rows: [{ expr: 'x', cond: 'x \\ge 0' }, { expr: '-x', cond: 'x < 0' }] },
            op: { id, type: 'op', value: '+' },
            raw: { id, type: 'raw', value: 'x' }
          };
          model.blocks.push(defaults[t]);
          latexText = modelToLatex(model);
          draw();
          notify();
        };
      });

      container.querySelector('#vm-latex-in').oninput = (e) => {
        latexText = e.target.value;
        refreshPreviewAndPlot();
      };

      container.querySelector('#vm-parse-latex').onclick = () => {
        latexText = container.querySelector('#vm-latex-in').value;
        model = parseLatexToModel(latexText, model);
        draw();
        notify();
      };

      container.querySelector('#vm-xmin').oninput = (e) => { model.plotMinX = Number(e.target.value); refreshPreviewAndPlot(); };
      container.querySelector('#vm-xmax').oninput = (e) => { model.plotMaxX = Number(e.target.value); refreshPreviewAndPlot(); };

      container.querySelector('#vm-copy-tex').onclick = () => navigator.clipboard?.writeText(`\\[\n${latexText}\n\\]`);
      container.querySelector('#vm-export-tex').onclick = () => {
        const doc = `\\documentclass{article}\n\\usepackage{amsmath,amssymb}\n\\begin{document}\n\\[\n${latexText}\n\\]\n\\end{document}\n`;
        window.typologyDesktop?.exportFile?.({ defaultName: 'math_function.tex', content: doc, isBase64: false });
      };
    }

    draw();
  }

  return { render, createDefaultModel, modelToLatex, parseLatexToModel };
})();