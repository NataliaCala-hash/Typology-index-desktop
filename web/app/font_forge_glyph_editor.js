// web/app/font_forge_glyph_editor.js
// File 2 of 4: Complete FontForge Point/Outline Bezier Editor & Calligraphr Freehand Canvas.
// Fixes:
//   - Exact 1000-UPM coordinate mapping via strokesToFontContoursWithMapper (no vertical offset)
//   - Per-grapheme positional variants (isol / init / medi / fina)
//   - Through-line guide rendering (Hindi shirorekha, Mongolian spine, custom axis)
//   - Full FontForge Element & Transform operations

window.FontForgeGlyphEditor = (() => {
  const CANVAS_W = 480;
  const CANVAS_H = 380;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function renderContoursPreviewDataUrl(contours, opts = {}) {
    const geom = window.FontForgeGeometry;
    const size = Number(opts.size || 160);
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const ctx = off.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    if (!geom || !Array.isArray(contours) || !contours.length) {
      return off.toDataURL('image/png');
    }

    const scale = size / 1000;
    const baseY = size * 0.8;
    const toScreen = (fx, fy) => ({
      x: fx * scale,
      y: baseY - fy * scale
    });

    geom.drawContoursOnCanvas2D(ctx, contours, toScreen, {
      fill: true,
      fillColor: '#0f172a',
      stroke: false
    });
    return off.toDataURL('image/png');
  }

  function nextAvailableChar(cl) {
    const used = new Set((cl.glyphs || []).map((g) => g.translit));
    const candidates = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    for (const ch of candidates) {
      if (!used.has(ch)) return ch;
    }
    return `g${(cl.glyphs || []).length + 1}`;
  }

  function renderEditorPanel(container, cl, callbacks = {}) {
    if (!container || !cl) return;
    const geom = window.FontForgeGeometry;
    if (!geom) {
      container.innerHTML = `<div class="card"><p style="color:var(--muted);">FontForgeGeometry is not loaded.</p></div>`;
      return;
    }

    if (!Array.isArray(cl.glyphs)) cl.glyphs = [];
    const throughCfg = geom.ensureThroughLineConfig(cl);

    let activeIdx = cl.glyphs.length ? 0 : -1;
    let activePosSlot = 'isol'; // 'isol' | 'init' | 'medi' | 'fina'
    let mode = 'pen';
    let showHandles = true;
    let showGuides = true;
    let nibAngleDeg = Number(cl.scriptConfig?.nibAngleDeg ?? 25);
    let nibSize = 8;
    let skewDeg = 0;
    let rotateDeg = 0;
    let gridStep = 10;
    let expandWidth = 65;
    let selectedContourIdx = 0;
    let selectedPointIdx = 0;
    let dragTarget = null;
    let activeFreehandStroke = null;
    let bgImageObj = null;
    let undoStack = [];
    let redoStack = [];
    let statusMsg = 'Draw directly on the canvas (accurate 1000-UPM mapping), or switch to Point/Handle Tool.';

    const getActiveGlyph = () => (activeIdx >= 0 && cl.glyphs[activeIdx] ? cl.glyphs[activeIdx] : null);

    const getSlotContours = (glyph) => {
      if (!glyph) return [];
      if (activePosSlot === 'isol') {
        if (!Array.isArray(glyph.contours)) glyph.contours = [];
        return glyph.contours;
      }
      const pv = geom.ensurePositionVariants(glyph);
      if (!pv[activePosSlot]) {
        pv[activePosSlot] = { contours: geom.cloneContours(glyph.contours || []), dataUrl: glyph.dataUrl || '' };
      }
      if (!Array.isArray(pv[activePosSlot].contours)) pv[activePosSlot].contours = [];
      return pv[activePosSlot].contours;
    };

    const setSlotContours = (glyph, nextContours) => {
      if (!glyph) return;
      const cloned = geom.cloneContours(nextContours || []);
      if (activePosSlot === 'isol') {
        glyph.contours = cloned;
        glyph.dataUrl = renderContoursPreviewDataUrl(cloned, { size: 160 });
      } else {
        const pv = geom.ensurePositionVariants(glyph);
        const preview = renderContoursPreviewDataUrl(cloned, { size: 160 });
        pv[activePosSlot] = { contours: cloned, dataUrl: preview };
        window.FontForgeMetricsKern?.setPositionalForm?.(
          window.FontForgeMetricsKern.ensureLayoutState(cl),
          glyph.translit,
          activePosSlot,
          `${glyph.translit}.${activePosSlot}`
        );
      }
    };

    const ensureGlyphForEditing = (preferredChar = '') => {
      let g = getActiveGlyph();
      if (g) return g;
      const ch = (preferredChar || nextAvailableChar(cl)).trim();
      g = {
        translit: ch,
        contours: [],
        positionVariants: { isol: null, init: null, medi: null, fina: null },
        dataUrl: '',
        source: 'forge-canvas'
      };
      cl.glyphs.push(g);
      activeIdx = cl.glyphs.length - 1;
      selectedContourIdx = 0;
      selectedPointIdx = 0;
      return g;
    };

    const pushUndo = (glyph) => {
      if (!glyph) return;
      undoStack.push(geom.cloneContours(getSlotContours(glyph)));
      if (undoStack.length > 35) undoStack.shift();
      redoStack = [];
    };

    const scale = 0.35;
    const originX = 48;
    const baselineY = 295;

    const toCanvas = (fx, fy) => ({
      x: originX + fx * scale,
      y: baselineY - fy * scale
    });
    const toFont = (cx, cy) => ({
      x: Math.round((cx - originX) / scale),
      y: Math.round((baselineY - cy) / scale)
    });

    const draw = () => {
      const glyph = getActiveGlyph();
      const contours = getSlotContours(glyph);
      const curContour = contours[selectedContourIdx] || null;
      const curPoint = curContour?.points?.[selectedPointIdx] || null;

      container.innerHTML = `
        <div class="grid-2" style="align-items:start;grid-template-columns:1.6fr 1fr;">
          <div class="card" style="border-left:4px solid #0284c7;">
            <div class="row" style="justify-content:space-between;margin-bottom:8px;gap:6px;flex-wrap:wrap;">
              <div class="row" style="gap:6px;">
                <select id="fe-glyph-sel" class="mono" style="font-weight:700;">
                  ${
                    cl.glyphs.length
                      ? cl.glyphs
                          .map(
                            (g, i) =>
                              `<option value="${i}" ${i === activeIdx ? 'selected' : ''}>Glyph "${escapeHtml(g.translit || '?')}" (${(g.contours || []).length}c)</option>`
                          )
                          .join('')
                      : '<option value="-1">Auto-draft on draw</option>'
                  }
                </select>
                <select id="fe-pos-slot" class="mono" title="Word position variant">
                  <option value="isol" ${activePosSlot === 'isol' ? 'selected' : ''}>Pos: Isolated (isol)</option>
                  <option value="init" ${activePosSlot === 'init' ? 'selected' : ''}>Pos: Start (init)</option>
                  <option value="medi" ${activePosSlot === 'medi' ? 'selected' : ''}>Pos: Middle (medi)</option>
                  <option value="fina" ${activePosSlot === 'fina' ? 'selected' : ''}>Pos: End (fina)</option>
                </select>
                <input id="fe-new-char" maxlength="2" value="${glyph ? escapeHtml(glyph.translit) : ''}" placeholder="Char" style="width:72px;" />
                <button type="button" class="btn" id="fe-add-glyph">+ New</button>
                ${glyph ? `<button type="button" class="btn ghost" id="fe-dup-glyph">Dup</button>` : ''}
                ${glyph ? `<button type="button" class="btn danger" id="fe-del-glyph">Del</button>` : ''}
              </div>
              <div class="row" style="gap:4px;">
                <button type="button" class="btn ghost" id="fe-undo" ${undoStack.length ? '' : 'disabled'}>↩</button>
                <button type="button" class="btn ghost" id="fe-redo" ${redoStack.length ? '' : 'disabled'}>↪</button>
              </div>
            </div>

            <div class="row" style="gap:5px;margin-bottom:8px;flex-wrap:wrap;">
              <button type="button" class="btn ${mode === 'pen' ? '' : 'ghost'}" id="fe-mode-pen">✒️ Calligraphic Nib</button>
              <button type="button" class="btn ${mode === 'points' ? '' : 'ghost'}" id="fe-mode-pts">🎯 Point / Handle Tool</button>
              <label style="font-size:11.5px;cursor:pointer;"><input type="checkbox" id="fe-handles-chk" ${showHandles ? 'checked' : ''} /> Handles</label>
              <label style="font-size:11.5px;cursor:pointer;"><input type="checkbox" id="fe-guides-chk" ${showGuides ? 'checked' : ''} /> Metrics & Through-Line</label>
              <label class="btn ghost" style="padding:3px 8px;font-size:11px;cursor:pointer;margin:0;">
                📷 Trace Image <input type="file" id="fe-bg-file" accept="image/*" style="display:none;" />
              </label>
            </div>

            <div style="display:flex;justify-content:center;background:var(--th-bg);border:1px solid var(--card-border);border-radius:6px;padding:6px;margin-bottom:8px;">
              <canvas id="fe-canvas" width="${CANVAS_W}" height="${CANVAS_H}" style="background:#ffffff;border:2px solid #475569;border-radius:4px;cursor:crosshair;touch-action:none;"></canvas>
            </div>

            <div class="row" style="gap:5px;flex-wrap:wrap;margin-bottom:6px;">
              <button type="button" class="btn ghost" id="fe-op-union">Remove Overlap</button>
              <button type="button" class="btn ghost" id="fe-op-intersect">Intersect</button>
              <button type="button" class="btn ghost" id="fe-op-diff">Difference</button>
              <button type="button" class="btn ghost" id="fe-op-extrema">Add Extrema</button>
              <button type="button" class="btn ghost" id="fe-op-dir">Correct Dir</button>
              <button type="button" class="btn ghost" id="fe-op-simplify">Simplify</button>
              <button type="button" class="btn ghost" id="fe-op-ring">+ Ring</button>
            </div>

            <div class="row" style="gap:5px;flex-wrap:wrap;">
              <button type="button" class="btn ghost" id="fe-op-flipx">Flip H</button>
              <button type="button" class="btn ghost" id="fe-op-flipy">Flip V</button>
              <label style="font-size:11px;">Rot: <input id="fe-rot" type="number" value="${rotateDeg}" style="width:52px;" />°</label>
              <button type="button" class="btn ghost" id="fe-op-rot">Rotate</button>
              <label style="font-size:11px;">Skew: <input id="fe-skew" type="number" value="${skewDeg}" style="width:52px;" />°</label>
              <button type="button" class="btn ghost" id="fe-op-skew">Skew</button>
              <label style="font-size:11px;">Grid: <input id="fe-grid" type="number" min="1" max="100" value="${gridStep}" style="width:52px;" /></label>
              <button type="button" class="btn ghost" id="fe-op-grid">Round</button>
              <label style="font-size:11px;">Stroke: <input id="fe-exp-w" type="number" min="10" max="300" value="${expandWidth}" style="width:56px;" /></label>
              <button type="button" class="btn secondary" id="fe-op-expand">Expand Stroke</button>
            </div>

            <div style="font-size:11.5px;color:#0284c7;margin-top:8px;"><strong>${escapeHtml(statusMsg)}</strong></div>
          </div>

          <div class="card" style="border-left:4px solid #7c3aed;">
            <h3 style="margin-top:0;">🎛️ FontForge Point & Nib Inspector</h3>

            ${
              curPoint
                ? `
              <div class="card" style="padding:9px;margin-bottom:10px;background:var(--table-bg);">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong class="mono">Contour #${selectedContourIdx + 1} • Pt #${selectedPointIdx + 1} (${escapeHtml(activePosSlot)})</strong>
                  <button type="button" class="btn danger" id="fe-pt-del" style="padding:2px 7px;font-size:10.5px;">Delete Pt</button>
                </div>
                <div class="row" style="gap:6px;margin-bottom:6px;">
                  <label style="font-size:11.5px;">Type:
                    <select id="fe-pt-type">
                      <option value="corner" ${curPoint.type === 'corner' ? 'selected' : ''}>corner (cusp)</option>
                      <option value="smooth" ${curPoint.type === 'smooth' ? 'selected' : ''}>smooth (collinear)</option>
                      <option value="tangent" ${curPoint.type === 'tangent' ? 'selected' : ''}>tangent</option>
                    </select>
                  </label>
                  <label style="font-size:11.5px;">X: <input id="fe-pt-x" class="mono" type="number" value="${curPoint.x}" style="width:68px;" /></label>
                  <label style="font-size:11.5px;">Y: <input id="fe-pt-y" class="mono" type="number" value="${curPoint.y}" style="width:68px;" /></label>
                </div>
                <div class="row" style="gap:5px;">
                  <button type="button" class="btn ghost" id="fe-pt-split" style="padding:3px 8px;font-size:11px;">+ Subdivide Next</button>
                  <button type="button" class="btn ghost" id="fe-pt-add" style="padding:3px 8px;font-size:11px;">+ Add Node</button>
                </div>
              </div>`
                : '<p style="font-size:12px;color:var(--muted);">Draw a stroke or click a Bézier point on the canvas to inspect or edit it.</p>'
            }

            <div class="card" style="padding:9px;margin-bottom:10px;background:var(--table-bg);">
              <strong style="font-size:12px;">Calligraphic Nib Settings</strong>
              <div class="row" style="gap:8px;margin-top:6px;">
                <label style="font-size:11.5px;">Angle: <input id="fe-nib-ang" type="number" min="0" max="90" value="${nibAngleDeg}" style="width:60px;" />°</label>
                <label style="font-size:11.5px;">Width: <input id="fe-nib-sz" type="number" min="2" max="28" value="${nibSize}" style="width:60px;" /></label>
              </div>
            </div>

            <div class="card" style="padding:9px;margin-bottom:0;background:var(--table-bg);">
              <strong style="font-size:12px;">Contour Stack (${contours.length})</strong>
              <div style="max-height:160px;overflow:auto;margin-top:6px;">
                ${
                  contours.length
                    ? contours
                        .map(
                          (c, idx) => `<div class="row" style="justify-content:space-between;font-size:11.5px;padding:3px 5px;background:${
                            idx === selectedContourIdx ? 'rgba(2,132,199,0.14)' : 'transparent'
                          };border-radius:4px;">
                            <span class="mono fe-pick-c" data-ci="${idx}" style="cursor:pointer;">Contour ${idx + 1} (${(c.points || []).length} pts)</span>
                            <button type="button" class="btn danger fe-del-c" data-ci="${idx}" style="padding:1px 6px;font-size:10px;">×</button>
                          </div>`
                        )
                        .join('')
                    : '<div style="font-size:11.5px;color:var(--muted);">No contours yet.</div>'
                }
              </div>
            </div>
          </div>
        </div>
      `;

      const canvas = container.querySelector('#fe-canvas');
      const ctx = canvas.getContext('2d');

      const paint = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        if (bgImageObj) {
          ctx.save();
          ctx.globalAlpha = 0.28;
          ctx.drawImage(bgImageObj, 0, 0, canvas.width, canvas.height);
          ctx.restore();
        }

        if (showGuides) {
          const lines = [
            { y: geom.DEFAULT_ASCENDER, col: 'rgba(2,132,199,0.55)', lbl: 'ASC' },
            { y: geom.DEFAULT_CAP_HEIGHT, col: 'rgba(100,116,139,0.45)', lbl: 'CAP' },
            { y: geom.DEFAULT_X_HEIGHT, col: 'rgba(16,185,129,0.55)', lbl: 'X-HT' },
            { y: 0, col: 'rgba(15,23,42,0.8)', lbl: 'BASE' },
            { y: geom.DEFAULT_DESCENDER, col: 'rgba(239,68,68,0.5)', lbl: 'DESC' }
          ];
          ctx.save();
          ctx.font = 'bold 9px Consolas, monospace';
          for (const ln of lines) {
            const p = toCanvas(0, ln.y);
            ctx.strokeStyle = ln.col;
            ctx.lineWidth = ln.y === 0 ? 1.5 : 1;
            ctx.setLineDash(ln.y === 0 ? [] : [4, 4]);
            ctx.beginPath();
            ctx.moveTo(0, p.y);
            ctx.lineTo(canvas.width, p.y);
            ctx.stroke();
            ctx.fillStyle = ln.col;
            ctx.fillText(ln.lbl, 6, p.y - 3);
          }

          // Through-line guide (Hindi shirorekha / Mongolian spine / custom)
          if (throughCfg.mode && throughCfg.mode !== 'none') {
            ctx.strokeStyle = 'rgba(236, 72, 153, 0.85)';
            ctx.lineWidth = 2.2;
            ctx.setLineDash([8, 4]);
            ctx.beginPath();
            if (throughCfg.axis === 'vertical' || throughCfg.mode === 'mongolian-spine') {
              const p = toCanvas(Number(throughCfg.offsetUpm || 420), 0);
              ctx.moveTo(p.x, 0);
              ctx.lineTo(p.x, canvas.height);
            } else {
              const p = toCanvas(0, Number(throughCfg.offsetUpm || 720));
              ctx.moveTo(0, p.y);
              ctx.lineTo(canvas.width, p.y);
            }
            ctx.stroke();
          }
          ctx.restore();
        }

        const curG = getActiveGlyph();
        const curContours = getSlotContours(curG);
        if (curG && curContours.length) {
          geom.drawContoursOnCanvas2D(ctx, curContours, toCanvas, {
            fill: true,
            fillColor: 'rgba(15, 23, 42, 0.25)',
            stroke: true,
            strokeColor: '#0284c7',
            lineWidth: 1.8
          });

          if (showHandles) {
            curContours.forEach((c, cIdx) => {
              (c.points || []).forEach((pt, pIdx) => {
                const pScreen = toCanvas(pt.x, pt.y);
                const hInScreen = toCanvas(pt.x + (pt.handleIn?.dx || 0), pt.y + (pt.handleIn?.dy || 0));
                const hOutScreen = toCanvas(pt.x + (pt.handleOut?.dx || 0), pt.y + (pt.handleOut?.dy || 0));

                ctx.strokeStyle = '#94a3b8';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(hInScreen.x, hInScreen.y);
                ctx.lineTo(pScreen.x, pScreen.y);
                ctx.lineTo(hOutScreen.x, hOutScreen.y);
                ctx.stroke();

                ctx.fillStyle = '#10b981';
                ctx.beginPath();
                ctx.arc(hInScreen.x, hInScreen.y, 3.5, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#f59e0b';
                ctx.beginPath();
                ctx.arc(hOutScreen.x, hOutScreen.y, 3.5, 0, Math.PI * 2);
                ctx.fill();

                const isSel = cIdx === selectedContourIdx && pIdx === selectedPointIdx;
                ctx.fillStyle = isSel ? '#dc2626' : pt.type === 'corner' ? '#0f172a' : '#2563eb';
                ctx.beginPath();
                ctx.arc(pScreen.x, pScreen.y, isSel ? 6 : 4.5, 0, Math.PI * 2);
                ctx.fill();
              });
            });
          }
        }

        if (activeFreehandStroke?.points?.length) {
          ctx.save();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = nibSize;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(activeFreehandStroke.points[0].x, activeFreehandStroke.points[0].y);
          for (let i = 1; i < activeFreehandStroke.points.length; i++) {
            ctx.lineTo(activeFreehandStroke.points[i].x, activeFreehandStroke.points[i].y);
          }
          ctx.stroke();
          ctx.restore();
        }
      };

      const hitTest = (cx, cy) => {
        const g = getActiveGlyph();
        const cs = getSlotContours(g);
        if (!g || !cs.length) return null;
        for (let cIdx = 0; cIdx < cs.length; cIdx++) {
          const pts = cs[cIdx].points || [];
          for (let pIdx = 0; pIdx < pts.length; pIdx++) {
            const pt = pts[pIdx];
            const hOut = toCanvas(pt.x + (pt.handleOut?.dx || 0), pt.y + (pt.handleOut?.dy || 0));
            if (Math.hypot(cx - hOut.x, cy - hOut.y) <= 7) return { kind: 'out', cIdx, pIdx };
            const hIn = toCanvas(pt.x + (pt.handleIn?.dx || 0), pt.y + (pt.handleIn?.dy || 0));
            if (Math.hypot(cx - hIn.x, cy - hIn.y) <= 7) return { kind: 'in', cIdx, pIdx };
            const pS = toCanvas(pt.x, pt.y);
            if (Math.hypot(cx - pS.x, cy - pS.y) <= 8) return { kind: 'point', cIdx, pIdx };
          }
        }
        return null;
      };

      canvas.onpointerdown = (ev) => {
        try { canvas.setPointerCapture(ev.pointerId); } catch {}
        const rect = canvas.getBoundingClientRect();
        const cx = (ev.clientX - rect.left) * (canvas.width / rect.width);
        const cy = (ev.clientY - rect.top) * (canvas.height / rect.height);

        if (mode === 'pen') {
          activeFreehandStroke = { points: [{ x: cx, y: cy }], size: nibSize };
          paint();
          return;
        }

        const hit = hitTest(cx, cy);
        const g = getActiveGlyph();
        if (hit && g) {
          pushUndo(g);
          selectedContourIdx = hit.cIdx;
          selectedPointIdx = hit.pIdx;
          dragTarget = { ...hit };
          paint();
        }
      };

      canvas.onpointermove = (ev) => {
        const rect = canvas.getBoundingClientRect();
        const cx = (ev.clientX - rect.left) * (canvas.width / rect.width);
        const cy = (ev.clientY - rect.top) * (canvas.height / rect.height);

        if (mode === 'pen' && activeFreehandStroke) {
          activeFreehandStroke.points.push({ x: cx, y: cy });
          paint();
          return;
        }

        const g = getActiveGlyph();
        const cs = getSlotContours(g);
        if (!dragTarget || !g) return;
        const c = cs[dragTarget.cIdx];
        const pt = c?.points?.[dragTarget.pIdx];
        if (!pt) return;

        const fCur = toFont(cx, cy);
        if (dragTarget.kind === 'point') {
          pt.x = fCur.x;
          pt.y = fCur.y;
        } else if (dragTarget.kind === 'out') {
          pt.handleOut = { dx: fCur.x - pt.x, dy: fCur.y - pt.y };
          geom.enforceNodeConstraints(c, dragTarget.pIdx, 'out');
        } else if (dragTarget.kind === 'in') {
          pt.handleIn = { dx: fCur.x - pt.x, dy: fCur.y - pt.y };
          geom.enforceNodeConstraints(c, dragTarget.pIdx, 'in');
        }
        paint();
      };

      const finishDrag = () => {
        if (mode === 'pen' && activeFreehandStroke) {
          const typedChar = container.querySelector('#fe-new-char')?.value?.trim() || '';
          const g = ensureGlyphForEditing(typedChar);
          const newContours = geom.strokesToFontContoursWithMapper(
            [{ tool: 'pen', size: nibSize, points: activeFreehandStroke.points }],
            toFont,
            { nibAngleDeg, nibRatio: 0.45, closeCircles: cl.scriptConfig?.closeCircles !== false }
          );
          if (newContours.length) {
            pushUndo(g);
            const merged = [...geom.cloneContours(getSlotContours(g)), ...newContours];
            setSlotContours(g, merged);
            selectedContourIdx = merged.length - 1;
            selectedPointIdx = 0;
            window.StudioStore?.saveNow?.();
            statusMsg = `Added ${newContours.length} Bézier contour(s) to "${g.translit}" [${activePosSlot}].`;
            callbacks.onGlyphsChanged?.();
          }
          activeFreehandStroke = null;
          draw();
          return;
        }

        const g = getActiveGlyph();
        if (dragTarget && g) {
          setSlotContours(g, getSlotContours(g));
          window.StudioStore?.saveNow?.();
          callbacks.onGlyphsChanged?.();
          draw();
        }
        dragTarget = null;
      };

      canvas.onpointerup = finishDrag;
      canvas.onpointercancel = finishDrag;

      // Controls
      container.querySelector('#fe-glyph-sel').onchange = (e) => { activeIdx = Number(e.target.value); selectedContourIdx = 0; selectedPointIdx = 0; draw(); };
      container.querySelector('#fe-pos-slot').onchange = (e) => { activePosSlot = e.target.value; selectedContourIdx = 0; selectedPointIdx = 0; draw(); };

      container.querySelector('#fe-add-glyph').onclick = () => {
        const ch = (container.querySelector('#fe-new-char').value || nextAvailableChar(cl)).trim();
        const existing = cl.glyphs.findIndex((g) => g.translit === ch);
        if (existing >= 0) {
          activeIdx = existing;
        } else {
          const rec = { translit: ch, contours: geom.createStarterGlyphContours('ring'), positionVariants: { isol: null, init: null, medi: null, fina: null }, dataUrl: '', source: 'forge-starter' };
          rec.dataUrl = renderContoursPreviewDataUrl(rec.contours, { size: 160 });
          cl.glyphs.push(rec);
          activeIdx = cl.glyphs.length - 1;
        }
        selectedContourIdx = 0;
        selectedPointIdx = 0;
        window.StudioStore?.saveNow?.();
        callbacks.onGlyphsChanged?.();
        draw();
      };

      container.querySelector('#fe-dup-glyph')?.addEventListener('click', () => {
        const g = getActiveGlyph();
        if (!g) return;
        const copy = {
          translit: nextAvailableChar(cl),
          contours: geom.cloneContours(g.contours || []),
          positionVariants: JSON.parse(JSON.stringify(g.positionVariants || { isol: null, init: null, medi: null, fina: null })),
          lsb: g.lsb,
          advanceWidth: g.advanceWidth,
          dataUrl: g.dataUrl,
          source: 'forge-dup'
        };
        cl.glyphs.push(copy);
        activeIdx = cl.glyphs.length - 1;
        window.StudioStore?.saveNow?.();
        callbacks.onGlyphsChanged?.();
        draw();
      });

      container.querySelector('#fe-del-glyph')?.addEventListener('click', () => {
        if (activeIdx < 0) return;
        cl.glyphs.splice(activeIdx, 1);
        activeIdx = cl.glyphs.length ? Math.min(activeIdx, cl.glyphs.length - 1) : -1;
        window.StudioStore?.saveNow?.();
        callbacks.onGlyphsChanged?.();
        draw();
      });

      container.querySelector('#fe-undo').onclick = () => {
        const g = getActiveGlyph();
        if (!g || !undoStack.length) return;
        redoStack.push(geom.cloneContours(getSlotContours(g)));
        setSlotContours(g, undoStack.pop());
        window.StudioStore?.saveNow?.();
        draw();
      };
      container.querySelector('#fe-redo').onclick = () => {
        const g = getActiveGlyph();
        if (!g || !redoStack.length) return;
        undoStack.push(geom.cloneContours(getSlotContours(g)));
        setSlotContours(g, redoStack.pop());
        window.StudioStore?.saveNow?.();
        draw();
      };

      container.querySelector('#fe-mode-pen').onclick = () => { mode = 'pen'; draw(); };
      container.querySelector('#fe-mode-pts').onclick = () => { mode = 'points'; draw(); };
      container.querySelector('#fe-handles-chk').onchange = (e) => { showHandles = e.target.checked; paint(); };
      container.querySelector('#fe-guides-chk').onchange = (e) => { showGuides = e.target.checked; paint(); };

      container.querySelector('#fe-bg-file').onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const im = new Image();
          im.onload = () => { bgImageObj = im; paint(); };
          im.src = String(reader.result || '');
        };
        reader.readAsDataURL(f);
      };

      const applyContourOp = (label, fn) => {
        const g = getActiveGlyph();
        if (!g) { statusMsg = 'Create or draw a glyph first.'; draw(); return; }
        pushUndo(g);
        setSlotContours(g, fn(geom.cloneContours(getSlotContours(g))));
        window.StudioStore?.saveNow?.();
        callbacks.onGlyphsChanged?.();
        statusMsg = label;
        draw();
      };

      container.querySelector('#fe-op-union').onclick = () => applyContourOp('Removed overlaps (Boolean Union).', (cs) => geom.booleanContours(cs, 'union'));
      container.querySelector('#fe-op-intersect').onclick = () => applyContourOp('Applied Boolean Intersect.', (cs) => geom.booleanContours(cs, 'intersect'));
      container.querySelector('#fe-op-diff').onclick = () => applyContourOp('Applied Boolean Difference.', (cs) => geom.booleanContours(cs, 'difference'));
      container.querySelector('#fe-op-extrema').onclick = () => applyContourOp('Added Bézier extrema points.', (cs) => geom.addExtremaToContours(cs));
      container.querySelector('#fe-op-dir').onclick = () => applyContourOp('Corrected contour winding directions.', (cs) => geom.correctContourDirections(cs));
      container.querySelector('#fe-op-simplify').onclick = () => applyContourOp('Simplified contour points.', (cs) => geom.simplifyContours(cs, 18));
      container.querySelector('#fe-op-ring').onclick = () => applyContourOp('Added hollow ring contour.', (cs) => [...cs, ...geom.createStarterGlyphContours('ring')]);

      container.querySelector('#fe-op-flipx').onclick = () => applyContourOp('Flipped horizontally.', (cs) => { const bb = geom.getContoursBoundingBox(cs); return geom.transformContours(cs, { sx: -1, originX: (bb.xMin + bb.xMax) * 0.5 }); });
      container.querySelector('#fe-op-flipy').onclick = () => applyContourOp('Flipped vertically.', (cs) => { const bb = geom.getContoursBoundingBox(cs); return geom.transformContours(cs, { sy: -1, originY: (bb.yMin + bb.yMax) * 0.5 }); });
      container.querySelector('#fe-rot').onchange = (e) => { rotateDeg = Number(e.target.value) || 0; };
      container.querySelector('#fe-op-rot').onclick = () => applyContourOp(`Rotated ${rotateDeg}°.`, (cs) => { const bb = geom.getContoursBoundingBox(cs); return geom.transformContours(cs, { rotateDeg, originX: (bb.xMin + bb.xMax) * 0.5, originY: (bb.yMin + bb.yMax) * 0.5 }); });
      container.querySelector('#fe-skew').onchange = (e) => { skewDeg = Number(e.target.value) || 0; };
      container.querySelector('#fe-op-skew').onclick = () => applyContourOp(`Applied ${skewDeg}° skew.`, (cs) => geom.transformContours(cs, { skewDeg, originY: 0 }));
      container.querySelector('#fe-grid').onchange = (e) => { gridStep = Math.max(1, Number(e.target.value) || 10); };
      container.querySelector('#fe-op-grid').onclick = () => applyContourOp(`Rounded coordinates to ${gridStep}-UPM grid.`, (cs) => geom.transformContours(cs, { roundToGrid: gridStep }));
      container.querySelector('#fe-exp-w').onchange = (e) => { expandWidth = Math.max(10, Number(e.target.value) || 65); };
      container.querySelector('#fe-op-expand').onclick = () => applyContourOp(`Expanded stroke (${expandWidth} UPM).`, (cs) => geom.expandStrokeContours(cs, { width: expandWidth, nibAngleDeg, calligraphic: true }));

      container.querySelector('#fe-nib-ang').onchange = (e) => { nibAngleDeg = Number(e.target.value) || 0; };
      container.querySelector('#fe-nib-sz').onchange = (e) => { nibSize = Number(e.target.value) || 8; };

      if (curPoint && curContour) {
        container.querySelector('#fe-pt-type').onchange = (e) => { pushUndo(glyph); curPoint.type = e.target.value; geom.enforceNodeConstraints(curContour, selectedPointIdx, 'out'); window.StudioStore?.saveNow?.(); paint(); };
        container.querySelector('#fe-pt-x').onchange = (e) => { pushUndo(glyph); curPoint.x = Number(e.target.value) || 0; setSlotContours(glyph, contours); window.StudioStore?.saveNow?.(); draw(); };
        container.querySelector('#fe-pt-y').onchange = (e) => { pushUndo(glyph); curPoint.y = Number(e.target.value) || 0; setSlotContours(glyph, contours); window.StudioStore?.saveNow?.(); draw(); };
        container.querySelector('#fe-pt-del').onclick = () => { pushUndo(glyph); curContour.points.splice(selectedPointIdx, 1); selectedPointIdx = Math.max(0, selectedPointIdx - 1); setSlotContours(glyph, contours); window.StudioStore?.saveNow?.(); draw(); };
        container.querySelector('#fe-pt-add').onclick = () => { pushUndo(glyph); curContour.points.splice(selectedPointIdx + 1, 0, geom.createPoint(curPoint.x + 80, curPoint.y + 40, 'corner')); selectedPointIdx += 1; setSlotContours(glyph, contours); window.StudioStore?.saveNow?.(); draw(); };
        container.querySelector('#fe-pt-split').onclick = () => {
          const pts = curContour.points || [];
          if (pts.length < 2) return;
          pushUndo(glyph);
          const a = pts[selectedPointIdx];
          const b = pts[(selectedPointIdx + 1) % pts.length];
          const sub = geom.subdivideCubic(
            { x: a.x, y: a.y },
            { x: a.x + (a.handleOut?.dx || 0), y: a.y + (a.handleOut?.dy || 0) },
            { x: b.x + (b.handleIn?.dx || 0), y: b.y + (b.handleIn?.dy || 0) },
            { x: b.x, y: b.y },
            0.5
          );
          const midPt = geom.createPoint(sub.right[0].x, sub.right[0].y, 'smooth', { dx: sub.left[2].x - sub.right[0].x, dy: sub.left[2].y - sub.right[0].y }, { dx: sub.right[1].x - sub.right[0].x, dy: sub.right[1].y - sub.right[0].y });
          a.handleOut = { dx: sub.left[1].x - a.x, dy: sub.left[1].y - a.y };
          b.handleIn = { dx: sub.right[2].x - b.x, dy: sub.right[2].y - b.y };
          pts.splice(selectedPointIdx + 1, 0, midPt);
          selectedPointIdx += 1;
          setSlotContours(glyph, contours);
          window.StudioStore?.saveNow?.();
          draw();
        };
      }

      container.querySelectorAll('.fe-pick-c').forEach((el) => { el.onclick = () => { selectedContourIdx = Number(el.dataset.ci); selectedPointIdx = 0; draw(); }; });
      container.querySelectorAll('.fe-del-c').forEach((btn) => {
        btn.onclick = () => {
          if (!glyph) return;
          pushUndo(glyph);
          contours.splice(Number(btn.dataset.ci), 1);
          selectedContourIdx = 0;
          selectedPointIdx = 0;
          setSlotContours(glyph, contours);
          window.StudioStore?.saveNow?.();
          draw();
        };
      });

      paint();
    };

    draw();
  }

  return {
    renderEditorPanel,
    renderContoursPreviewDataUrl
  };
})();