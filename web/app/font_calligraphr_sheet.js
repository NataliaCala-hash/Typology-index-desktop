// web/app/font_calligraphr_sheet.js
// File 3 of 6: Calligraphr Template Generator, Multi-Cell Sheet Scanner/Slicer,
// Bitmap-to-Bezier Contour Vectorizer & Multi-Variant Handwriting Engine.

window.FontCalligraphrSheet = (() => {
  const DEFAULT_CHARSET =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,!?;:-';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function ensureVariantsState(cl) {
    if (!cl.fontVariants || typeof cl.fontVariants !== 'object') {
      cl.fontVariants = {
        enabled: true,
        variantsPerGlyph: 2,
        baselineJitter: 14,
        scaleJitter: 0.04,
        slantJitter: 2.2,
        byGlyph: {} // { [translit]: [{ contours, dataUrl, source }] }
      };
    }
    if (!cl.fontVariants.byGlyph || typeof cl.fontVariants.byGlyph !== 'object') {
      cl.fontVariants.byGlyph = {};
    }
    return cl.fontVariants;
  }

  /**
   * Generates a Calligraphr-style template sheet canvas (with baseline, ascender,
   * x-height, and descender guides + character labels) and returns a PNG data URL.
   */
  function generateTemplateSheetDataUrl(charset = DEFAULT_CHARSET, opts = {}) {
    const chars = [...String(charset || DEFAULT_CHARSET).replace(/\s+/g, '')];
    const cols = Math.max(4, Number(opts.cols || 8));
    const cellW = Number(opts.cellW || 160);
    const cellH = Number(opts.cellH || 190);
    const pad = 24;
    const rows = Math.max(1, Math.ceil(chars.length / cols));

    const canvas = document.createElement('canvas');
    canvas.width = pad * 2 + cols * cellW;
    canvas.height = pad * 2 + rows * cellH + 46;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px Tahoma, sans-serif';
    ctx.fillText(
      `Calligraphr Template Sheet — ${chars.length} Glyphs (Guides: Ascender / X-Height / Baseline / Descender)`,
      pad,
      30
    );

    const topY = 48;
    for (let i = 0; i < chars.length; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = pad + c * cellW;
      const y = topY + r * cellH;

      // Cell border
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, cellW, cellH);

      // Character label badge
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x + 1, y + 1, 34, 22);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.fillText(chars[i], x + 11, y + 17);

      // Guides
      const baseY = y + cellH * 0.72;
      const xHeightY = y + cellH * 0.44;
      const ascY = y + cellH * 0.22;
      const descY = y + cellH * 0.90;

      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)';
      ctx.beginPath();
      ctx.moveTo(x + 6, ascY); ctx.lineTo(x + cellW - 6, ascY);
      ctx.moveTo(x + 6, descY); ctx.lineTo(x + cellW - 6, descY);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(2, 132, 199, 0.55)';
      ctx.beginPath();
      ctx.moveTo(x + 6, xHeightY); ctx.lineTo(x + cellW - 6, xHeightY);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x + 6, baseY); ctx.lineTo(x + cellW - 6, baseY);
      ctx.stroke();
      ctx.restore();
    }

    return canvas.toDataURL('image/png');
  }

  /**
   * Traces a single cell canvas into 1000-UPM FontForgeGeometry contours
   * using boundary edge-loop extraction + Catmull-Rom Bezier fitting.
   */
  function cellCanvasToContours(cellCanvas, threshold = 175) {
    const geom = window.FontForgeGeometry;
    if (!geom) return [];

    const N = 96;
    const off = document.createElement('canvas');
    off.width = N;
    off.height = N;
    const octx = off.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, N, N);
    octx.drawImage(cellCanvas, 0, 0, N, N);
    const data = octx.getImageData(0, 0, N, N).data;

    const grid = Array.from({ length: N }, () => new Uint8Array(N));
    let minX = N, maxX = -1, minY = N, maxY = -1;
    let inkCount = 0;

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const idx = (y * N + x) * 4;
        if (data[idx + 3] < 35) continue;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < threshold) {
          grid[y][x] = 1;
          inkCount += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (inkCount < 18 || maxX <= minX || maxY <= minY) return [];

    const adj = new Map();
    const addEdge = (x1, y1, x2, y2) => {
      const k = `${x1},${y1}`;
      if (!adj.has(k)) adj.set(k, []);
      adj.get(k).push({ x1, y1, x2, y2, used: false });
    };

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!grid[y][x]) continue;
        if (y === 0 || !grid[y - 1][x]) addEdge(x, y, x + 1, y);
        if (x === N - 1 || !grid[y][x + 1]) addEdge(x + 1, y, x + 1, y + 1);
        if (y === N - 1 || !grid[y + 1][x]) addEdge(x + 1, y + 1, x, y + 1);
        if (x === 0 || !grid[y][x - 1]) addEdge(x, y + 1, x, y);
      }
    }

    const spanW = Math.max(8, maxX - minX + 1);
    const spanH = Math.max(8, maxY - minY + 1);
    const scale = Math.min(720 / spanW, 680 / spanH);
    const baseYFont = 60;

    const contours = [];
    for (const edgeList of adj.values()) {
      for (const start of edgeList) {
        if (start.used) continue;
        const pts = [{ x: start.x1, y: start.y1 }];
        let cur = start;
        while (cur && !cur.used) {
          cur.used = true;
          pts.push({ x: cur.x2, y: cur.y2 });
          const nexts = adj.get(`${cur.x2},${cur.y2}`) || [];
          cur = nexts.find((e) => !e.used) || null;
        }
        if (pts.length < 8) continue;
        pts.pop();

        // Subsample boundary loop
        const sampled = [];
        for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 18))) {
          sampled.push({
            x: 80 + (pts[i].x - minX) * scale,
            y: baseYFont + (maxY - pts[i].y) * scale
          });
        }
        const bez = geom.polylineRingToBezierContour(sampled, true, 0.35);
        if (bez) contours.push(bez);
      }
    }

    return geom.correctContourDirections(contours);
  }

  /**
   * Slices a Calligraphr-style scanned sheet image into individual glyph entries
   * matching the given charset and grid dimensions.
   */
  async function sliceSheetImageToGlyphs(imgDataUrl, charset, cols = 8, rows = null, threshold = 175) {
    const chars = [...String(charset || DEFAULT_CHARSET).replace(/\s+/g, '')];
    const safeCols = Math.max(1, Number(cols) || 8);
    const safeRows = Math.max(1, Number(rows) || Math.ceil(chars.length / safeCols));

    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = imgDataUrl;
    });

    const pad = 24;
    const headerH = 48;
    const usableW = Math.max(1, img.naturalWidth - pad * 2);
    const usableH = Math.max(1, img.naturalHeight - pad - headerH);
    const cellW = usableW / safeCols;
    const cellH = usableH / safeRows;

    const results = [];
    for (let i = 0; i < chars.length; i++) {
      const r = Math.floor(i / safeCols);
      const c = i % safeCols;
      const sx = pad + c * cellW + cellW * 0.06;
      const sy = headerH + r * cellH + cellH * 0.16;
      const sw = cellW * 0.88;
      const sh = cellH * 0.74;

      const cellCanvas = document.createElement('canvas');
      cellCanvas.width = 160;
      cellCanvas.height = 160;
      const cctx = cellCanvas.getContext('2d');
      cctx.fillStyle = '#ffffff';
      cctx.fillRect(0, 0, 160, 160);
      cctx.drawImage(img, sx, sy, sw, sh, 12, 12, 136, 136);

      const contours = cellCanvasToContours(cellCanvas, threshold);
      if (!contours.length) continue;

      results.push({
        translit: chars[i],
        contours,
        dataUrl: cellCanvas.toDataURL('image/png'),
        source: 'calligraphr-sheet'
      });
    }

    return results;
  }

  /**
   * Generates randomized Calligraphr handwriting variants for every glyph in cl.glyphs.
   */
  function generateVariantsForConlang(cl) {
    const geom = window.FontForgeGeometry;
    const fv = ensureVariantsState(cl);
    if (!geom) return 0;

    let totalGenerated = 0;
    const countPer = Math.max(1, Math.min(6, Number(fv.variantsPerGlyph || 2)));

    for (const g of cl.glyphs || []) {
      if (!g.translit || !Array.isArray(g.contours) || !g.contours.length) continue;
      const list = [];
      for (let v = 1; v <= countPer; v++) {
        const vContours = geom.generateHandwritingVariantContours(g.contours, {
          seed: (g.translit.codePointAt(0) || 1) * 97 + v * 31,
          baselineJitter: fv.baselineJitter,
          scaleJitter: fv.scaleJitter,
          slantJitter: fv.slantJitter
        });
        list.push({
          contours: vContours,
          source: 'calligraphr-jitter'
        });
        totalGenerated += 1;
      }
      fv.byGlyph[g.translit] = list;
    }

    window.StudioStore?.saveNow?.();
    return totalGenerated;
  }

  function renderCalligraphrPanel(container, cl, callbacks = {}) {
    if (!container || !cl) return;
    const fv = ensureVariantsState(cl);
    let charset = DEFAULT_CHARSET;
    let cols = 8;
    let threshold = 175;
    let sheetDataUrl = '';
    let statusMsg = 'Download or print a template sheet, draw/scan your glyphs, then slice & import into FontForge.';

    const draw = () => {
      container.innerHTML = `
        <div class="card" style="border-left:4px solid #ec4899;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">📋 Calligraphr Template Sheet Generator & Multi-Cell Scanner</h3>
              <div style="font-size:11.5px;color:var(--muted);">Generate guided sheets, slice scanned sheets into vector glyphs, and synthesize handwriting variants.</div>
            </div>
            <span class="pill">${(cl.glyphs || []).length} Active Glyphs</span>
          </div>

          <div class="row" style="gap:6px;margin-bottom:8px;">
            <input id="cf-charset" class="mono" value="${escapeHtml(charset)}" style="flex:1;" placeholder="Characters to include on sheet..." />
            <label style="font-size:11.5px;">Cols: <input id="cf-cols" type="number" min="4" max="16" value="${cols}" style="width:56px;" /></label>
            <label style="font-size:11.5px;">Thresh: <input id="cf-thresh" type="number" min="60" max="240" value="${threshold}" style="width:66px;" /></label>
            <button type="button" class="btn" id="cf-gen-sheet">🖨️ Generate Template</button>
            <label class="btn secondary" style="cursor:pointer;margin:0;">
              📂 Slice Scanned Sheet <input type="file" id="cf-slice-file" accept="image/*" style="display:none;" />
            </label>
          </div>

          <div style="font-size:12px;color:#0284c7;margin-bottom:8px;"><strong>${escapeHtml(statusMsg)}</strong></div>

          ${
            sheetDataUrl
              ? `<div style="max-height:280px;overflow:auto;border:1px solid var(--card-border);border-radius:6px;padding:6px;background:#ffffff;">
                  <img src="${sheetDataUrl}" style="max-width:100%;height:auto;display:block;" />
                </div>`
              : ''
          }
        </div>

        <div class="card" style="border-left:4px solid #8b5cf6;">
          <h3 style="margin-top:0;">✍️ Handwriting Randomization & Variants (Calligraphr Style)</h3>
          <div class="row" style="gap:10px;margin-bottom:8px;">
            <label style="font-size:11.5px;"><input type="checkbox" id="cf-var-en" ${fv.enabled !== false ? 'checked' : ''} /> Enable Variants</label>
            <label style="font-size:11.5px;">Variants/Glyph: <input id="cf-var-cnt" type="number" min="1" max="6" value="${fv.variantsPerGlyph || 2}" style="width:56px;" /></label>
            <label style="font-size:11.5px;">Baseline Jitter: <input id="cf-var-base" type="number" min="0" max="60" value="${fv.baselineJitter ?? 14}" style="width:62px;" /></label>
            <label style="font-size:11.5px;">Scale ±%: <input id="cf-var-scale" type="number" step="0.01" min="0" max="0.25" value="${fv.scaleJitter ?? 0.04}" style="width:66px;" /></label>
            <label style="font-size:11.5px;">Slant ±°: <input id="cf-var-slant" type="number" step="0.5" min="0" max="12" value="${fv.slantJitter ?? 2.2}" style="width:62px;" /></label>
            <button type="button" class="btn secondary" id="cf-var-gen" style="margin-left:auto;">🎲 Generate Variants</button>
          </div>
          <div style="font-size:11.5px;color:var(--muted);">
            Generated variants are stored per character in <code>cl.fontVariants.byGlyph</code> and used by the live specimen renderer for organic handwriting cadence.
          </div>
        </div>
      `;

      container.querySelector('#cf-charset').oninput = (e) => { charset = e.target.value; };
      container.querySelector('#cf-cols').onchange = (e) => { cols = Number(e.target.value) || 8; };
      container.querySelector('#cf-thresh').onchange = (e) => { threshold = Number(e.target.value) || 175; };

      container.querySelector('#cf-gen-sheet').onclick = () => {
        sheetDataUrl = generateTemplateSheetDataUrl(charset, { cols });
        statusMsg = `Generated template sheet (${charset.replace(/\s+/g, '').length} glyphs). Click to download or print.`;
        draw();
      };

      container.querySelector('#cf-slice-file').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = async () => {
          sheetDataUrl = String(reader.result || '');
          const sliced = await sliceSheetImageToGlyphs(sheetDataUrl, charset, cols, null, threshold);
          if (!Array.isArray(cl.glyphs)) cl.glyphs = [];
          for (const sg of sliced) {
            const idx = cl.glyphs.findIndex((g) => g.translit === sg.translit);
            const rec = {
              translit: sg.translit,
              contours: sg.contours,
              dataUrl: sg.dataUrl,
              source: 'calligraphr-sheet'
            };
            if (idx >= 0) cl.glyphs[idx] = { ...cl.glyphs[idx], ...rec };
            else cl.glyphs.push(rec);
          }
          window.StudioStore?.saveNow?.();
          statusMsg = `Sliced & vectorized ${sliced.length} glyph(s) from ${f.name}.`;
          callbacks.onGlyphsImported?.(sliced.length);
          draw();
        };
        reader.readAsDataURL(f);
      };

      container.querySelector('#cf-var-en').onchange = (e) => { fv.enabled = e.target.checked; window.StudioStore?.saveNow?.(); };
      container.querySelector('#cf-var-cnt').onchange = (e) => { fv.variantsPerGlyph = Number(e.target.value) || 2; window.StudioStore?.saveNow?.(); };
      container.querySelector('#cf-var-base').onchange = (e) => { fv.baselineJitter = Number(e.target.value) || 0; window.StudioStore?.saveNow?.(); };
      container.querySelector('#cf-var-scale').onchange = (e) => { fv.scaleJitter = Number(e.target.value) || 0; window.StudioStore?.saveNow?.(); };
      container.querySelector('#cf-var-slant').onchange = (e) => { fv.slantJitter = Number(e.target.value) || 0; window.StudioStore?.saveNow?.(); };

      container.querySelector('#cf-var-gen').onclick = () => {
        const n = generateVariantsForConlang(cl);
        statusMsg = `Generated ${n} randomized handwriting variant contours across ${cl.glyphs.length} glyphs.`;
        callbacks.onVariantsGenerated?.(n);
        draw();
      };
    };

    draw();
  }

  return {
    DEFAULT_CHARSET,
    ensureVariantsState,
    generateTemplateSheetDataUrl,
    cellCanvasToContours,
    sliceSheetImageToGlyphs,
    generateVariantsForConlang,
    renderCalligraphrPanel
  };
})();