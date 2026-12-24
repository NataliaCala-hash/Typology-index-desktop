// web/app/conlang_font_studio.js
// Modular Conlang Font Studio:
//   - Script & through-line / flow metadata (horizontal/vertical, shirorekha, spine)
//   - OpenType (.otf) glyph scanner & stroke smoother
//   - Glyph inventory & typable specimen playground with live through-line overlay

window.ConlangFontStudio = (() => {
  const DEFAULT_SCRIPT_CONFIG = {
    scriptName: 'Custom Script',
    direction: 'ltr', // 'ltr' | 'rtl' | 'ttb'
    throughLine: {
      enabled: false,
      mode: 'top-bar', // 'top-bar' | 'baseline' | 'vertical-spine'
      offsetPx: 14,
      thicknessPx: 2,
      color: '#0284c7'
    },
    smoothingPasses: 2
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function ensureScriptConfig(cl) {
    if (!cl || typeof cl !== 'object') return { ...DEFAULT_SCRIPT_CONFIG };
    if (!Array.isArray(cl.glyphs)) cl.glyphs = [];
    if (!cl.scriptConfig || typeof cl.scriptConfig !== 'object') {
      cl.scriptConfig = JSON.parse(JSON.stringify(DEFAULT_SCRIPT_CONFIG));
    }
    const sc = cl.scriptConfig;
    if (!sc.throughLine || typeof sc.throughLine !== 'object') {
      sc.throughLine = { ...DEFAULT_SCRIPT_CONFIG.throughLine };
    } else {
      sc.throughLine = { ...DEFAULT_SCRIPT_CONFIG.throughLine, ...sc.throughLine };
    }
    if (!Number.isFinite(Number(sc.smoothingPasses))) sc.smoothingPasses = 2;
    return sc;
  }

  /**
   * Smooths an array of { x, y } points using Chaikin-style corner cutting / averaging.
   */
  function smoothStrokePoints(points = [], passes = 2) {
    let pts = Array.isArray(points) ? points.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 })) : [];
    const steps = Math.max(0, Math.min(6, Number(passes) || 0));
    for (let s = 0; s < steps; s++) {
      if (pts.length < 3) break;
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
      next.push(pts[pts.length - 1]);
      pts = next;
    }
    return pts;
  }

  function pointsToSvgPath(points = []) {
    if (!points.length) return '';
    return points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
  }

  /**
   * Lightweight OpenType (.otf / .ttf) metadata & glyph-table scanner.
   * Extracts sfnt table tags, name strings (best-effort), and glyph count when available.
   */
  async function scanOpenTypeFile(file) {
    if (!file) return { ok: false, error: 'No file provided.' };
    const buf = await file.arrayBuffer();
    const view = new DataView(buf);
    if (view.byteLength < 12) {
      return { ok: false, error: 'File is too small to be a valid OpenType/TrueType font.' };
    }

    const numTables = view.getUint16(4, false);
    const tables = [];
    let numGlyphs = null;

    for (let i = 0; i < numTables; i++) {
      const offset = 12 + i * 16;
      if (offset + 16 > view.byteLength) break;
      const tag = String.fromCharCode(
        view.getUint8(offset),
        view.getUint8(offset + 1),
        view.getUint8(offset + 2),
        view.getUint8(offset + 3)
      );
      const tableOffset = view.getUint32(offset + 8, false);
      const length = view.getUint32(offset + 12, false);
      tables.push({ tag, offset: tableOffset, length });

      if (tag === 'maxp' && tableOffset + 6 <= view.byteLength) {
        numGlyphs = view.getUint16(tableOffset + 4, false);
      }
    }

    return {
      ok: true,
      fileName: file.name,
      byteLength: view.byteLength,
      tableCount: tables.length,
      tables: tables.map((t) => t.tag),
      numGlyphs
    };
  }

  function buildGlyphSvg(glyph, throughLine) {
    const strokes = Array.isArray(glyph?.strokes) ? glyph.strokes : [];
    const paths = strokes
      .map((st) => {
        const pts = Array.isArray(st) ? st : st?.points || [];
        const d = pointsToSvgPath(pts);
        return d ? `<path d="${escapeHtml(d)}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />` : '';
      })
      .join('');

    const tl = throughLine?.enabled
      ? throughLine.mode === 'vertical-spine'
        ? `<line x1="${50 + Number(throughLine.offsetPx || 0)}" y1="4" x2="${50 + Number(throughLine.offsetPx || 0)}" y2="96" stroke="${escapeHtml(throughLine.color || '#0284c7')}" stroke-width="${Number(throughLine.thicknessPx || 2)}" />`
        : `<line x1="4" y1="${Number(throughLine.offsetPx || 18)}" x2="96" y2="${Number(throughLine.offsetPx || 18)}" stroke="${escapeHtml(throughLine.color || '#0284c7')}" stroke-width="${Number(throughLine.thicknessPx || 2)}" />`
      : '';

    return `<svg viewBox="0 0 100 100" width="56" height="56" style="display:block;">${tl}${paths || `<text x="50" y="62" text-anchor="middle" font-size="38" fill="currentColor">${escapeHtml(glyph?.symbol || '?')}</text>`}</svg>`;
  }

  function render(container, cl, callbacks = {}) {
    if (!container || !cl) return;
    const sc = ensureScriptConfig(cl);
    const tl = sc.throughLine;
    let scanReport = null;
    let specimenText = cl._fontSpecimenText || cl.glyphs.slice(0, 8).map((g) => g.symbol || g.name).join(' ') || 'a b c';

    const draw = () => {
      container.innerHTML = `
        <div class="card" style="border-left:4px solid #8b5cf6;margin-bottom:10px;">
          <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">✍️ Font Creator, OTF Scanner & Script Flow — ${escapeHtml(cl.name)}</h3>
              <div style="font-size:11.5px;color:var(--muted);">
                ${cl.glyphs.length} glyphs • Direction: <strong>${escapeHtml(sc.direction.toUpperCase())}</strong> • Smoothing: ${sc.smoothingPasses} pass(es)
              </div>
            </div>
            <div class="row" style="gap:6px;">
              <label class="btn secondary" style="padding:4px 9px;font-size:11.5px;cursor:pointer;">
                🔍 Scan .OTF / .TTF
                <input type="file" id="cfs-otf-input" accept=".otf,.ttf,.woff,.woff2" style="display:none;" />
              </label>
            </div>
          </div>

          <div class="grid-2" style="gap:10px;margin-bottom:10px;">
            <div class="card" style="padding:8px 10px;margin-bottom:0;background:var(--table-bg);">
              <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Script & Through-Lines (Shirorekha / Spine)</div>
              <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <input id="cfs-script-name" value="${escapeHtml(sc.scriptName)}" placeholder="Script Name" style="flex:1;min-width:130px;" />
                <select id="cfs-dir">
                  <option value="ltr" ${sc.direction === 'ltr' ? 'selected' : ''}>LTR</option>
                  <option value="rtl" ${sc.direction === 'rtl' ? 'selected' : ''}>RTL</option>
                  <option value="ttb" ${sc.direction === 'ttb' ? 'selected' : ''}>Top-to-Bottom</option>
                </select>
                <label style="font-size:11.5px;">Smooth
                  <input id="cfs-smooth" type="number" min="0" max="6" value="${sc.smoothingPasses}" style="width:52px;" />
                </label>
              </div>
              <div class="row" style="gap:8px;flex-wrap:wrap;font-size:11.5px;">
                <label><input type="checkbox" id="cfs-tl-en" ${tl.enabled ? 'checked' : ''} /> Through-Line</label>
                <select id="cfs-tl-mode">
                  <option value="top-bar" ${tl.mode === 'top-bar' ? 'selected' : ''}>Top Bar (Shirorekha)</option>
                  <option value="baseline" ${tl.mode === 'baseline' ? 'selected' : ''}>Baseline</option>
                  <option value="vertical-spine" ${tl.mode === 'vertical-spine' ? 'selected' : ''}>Vertical Spine</option>
                </select>
                <label>Offset <input id="cfs-tl-off" type="number" value="${tl.offsetPx}" style="width:56px;" /></label>
                <label>Width <input id="cfs-tl-w" type="number" min="1" max="10" value="${tl.thicknessPx}" style="width:50px;" /></label>
                <input id="cfs-tl-col" type="color" value="${escapeHtml(tl.color)}" />
              </div>
            </div>

            <div class="card" style="padding:8px 10px;margin-bottom:0;background:var(--table-bg);">
              <div style="font-size:11.5px;font-weight:700;margin-bottom:6px;">Add / Register Glyph</div>
              <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <input id="cfs-g-name" placeholder="Name (e.g. ka)" style="width:110px;" />
                <input id="cfs-g-sym" placeholder="Symbol / IPA" style="width:105px;" />
                <input id="cfs-g-pts" class="mono" placeholder="Points (10,20 50,80 90,20)" style="flex:1;min-width:160px;" />
                <button type="button" class="btn" id="cfs-g-add" style="padding:4px 9px;font-size:11.5px;">+ Glyph</button>
              </div>
              <div id="cfs-otf-report" class="mono" style="font-size:11px;color:var(--muted);">
                ${
                  scanReport
                    ? scanReport.ok
                      ? `OTF: ${escapeHtml(scanReport.fileName)} (${scanReport.byteLength}B, ${scanReport.tableCount} tables, glyphs: ${scanReport.numGlyphs ?? 'n/a'})`
                      : `Error: ${escapeHtml(scanReport.error)}`
                    : 'No .otf/.ttf scanned yet.'
                }
              </div>
            </div>
          </div>

          <div class="card" style="padding:8px 10px;margin-bottom:0;">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <strong style="font-size:12px;">Typable Specimen Playground</strong>
              <input id="cfs-spec-inp" value="${escapeHtml(specimenText)}" placeholder="Type glyphs or symbols..." style="width:280px;font-size:12px;" />
            </div>
            <div style="position:relative;padding:12px;border:1px solid var(--card-border);border-radius:6px;background:var(--table-bg);min-height:68px;direction:${sc.direction === 'rtl' ? 'rtl' : 'ltr'};">
              ${
                tl.enabled && tl.mode !== 'vertical-spine'
                  ? `<div style="position:absolute;left:0;right:0;top:${Number(tl.offsetPx || 18)}px;height:${Number(tl.thicknessPx || 2)}px;background:${escapeHtml(tl.color)};pointer-events:none;"></div>`
                  : ''
              }
              <div id="cfs-spec-stage" class="row" style="gap:8px;flex-wrap:wrap;align-items:center;">
                ${specimenText
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((tok) => {
                    const match = cl.glyphs.find((g) => g.symbol === tok || g.name === tok);
                    return match
                      ? `<div class="pill" style="padding:4px 8px;">${buildGlyphSvg(match, tl)}</div>`
                      : `<span class="pill" style="font-size:15px;">${escapeHtml(tok)}</span>`;
                  })
                  .join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 style="margin-top:0;">Glyph Inventory (${cl.glyphs.length})</h3>
          <div class="row" style="gap:8px;flex-wrap:wrap;">
            ${
              cl.glyphs.length
                ? cl.glyphs
                    .map(
                      (g, i) => `
                  <div class="card" style="padding:8px 10px;margin-bottom:0;min-width:130px;">
                    <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                      <strong style="font-size:12px;">${escapeHtml(g.name || g.symbol)}</strong>
                      <button type="button" class="btn danger cfs-g-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                    </div>
                    ${buildGlyphSvg(g, tl)}
                    <div class="mono" style="font-size:10.5px;color:var(--muted);margin-top:4px;">${escapeHtml(g.symbol || '')}</div>
                  </div>`
                    )
                    .join('')
                : '<p style="color:var(--muted);font-size:12px;">No custom glyphs added yet.</p>'
            }
          </div>
        </div>
      `;

      container.querySelector('#cfs-otf-input').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        scanReport = await scanOpenTypeFile(f);
        draw();
      };

      container.querySelector('#cfs-script-name').oninput = (e) => { sc.scriptName = e.target.value; window.StudioStore?.commit?.(); };
      container.querySelector('#cfs-dir').onchange = (e) => { sc.direction = e.target.value; window.StudioStore?.saveNow?.(); draw(); };
      container.querySelector('#cfs-smooth').onchange = (e) => { sc.smoothingPasses = Number(e.target.value) || 0; window.StudioStore?.saveNow?.(); draw(); };
      container.querySelector('#cfs-tl-en').onchange = (e) => { tl.enabled = e.target.checked; window.StudioStore?.saveNow?.(); draw(); };
      container.querySelector('#cfs-tl-mode').onchange = (e) => { tl.mode = e.target.value; window.StudioStore?.saveNow?.(); draw(); };
      container.querySelector('#cfs-tl-off').onchange = (e) => { tl.offsetPx = Number(e.target.value) || 0; window.StudioStore?.saveNow?.(); draw(); };
      container.querySelector('#cfs-tl-w').onchange = (e) => { tl.thicknessPx = Number(e.target.value) || 2; window.StudioStore?.saveNow?.(); draw(); };
      container.querySelector('#cfs-tl-col').oninput = (e) => { tl.color = e.target.value; window.StudioStore?.commit?.(); draw(); };

      container.querySelector('#cfs-spec-inp').oninput = (e) => {
        specimenText = e.target.value;
        cl._fontSpecimenText = specimenText;
        draw();
      };

      container.querySelector('#cfs-g-add').onclick = () => {
        const name = container.querySelector('#cfs-g-name').value.trim();
        const symbol = container.querySelector('#cfs-g-sym').value.trim() || name;
        const rawPts = container.querySelector('#cfs-g-pts').value.trim();
        if (!name && !symbol) return;

        const strokes = [];
        if (rawPts) {
          const pts = rawPts
            .split(/\s+/)
            .map((pair) => pair.split(',').map(Number))
            .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
            .map(([x, y]) => ({ x, y }));
          if (pts.length) strokes.push(smoothStrokePoints(pts, sc.smoothingPasses));
        }

        cl.glyphs.unshift({
          id: `gly-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: name || symbol,
          symbol,
          strokes
        });
        window.StudioStore?.saveNow?.();
        callbacks.onGlyphsChanged?.();
        draw();
      };

      container.querySelectorAll('.cfs-g-del').forEach((btn) => {
        btn.onclick = () => {
          cl.glyphs.splice(Number(btn.dataset.i), 1);
          window.StudioStore?.saveNow?.();
          callbacks.onGlyphsChanged?.();
          draw();
        };
      });
    };

    draw();
  }

  return {
    DEFAULT_SCRIPT_CONFIG,
    ensureScriptConfig,
    smoothStrokePoints,
    pointsToSvgPath,
    scanOpenTypeFile,
    render
  };
})();