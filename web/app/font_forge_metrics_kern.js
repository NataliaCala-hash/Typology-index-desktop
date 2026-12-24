// web/app/font_forge_metrics_kern.js
// File 3 of 4: FontForge Metrics Window, Kerning Classes/Pairs & OpenType Layout Rules
// (GSUB ligatures, positional forms init/medi/fina/isol, through-line shaping & GPOS anchors).

window.FontForgeMetricsKern = (() => {
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function ensureLayoutState(cl) {
    if (!cl.fontLayout || typeof cl.fontLayout !== 'object') {
      cl.fontLayout = {
        defaultAdvanceWidth: 600,
        defaultSideBearing: 60,
        kernPairs: [],       // [{ left, right, value }]
        kernClasses: [],     // [{ id, name, leftGlyphs: [], rightGlyphs: [], value }]
        ligatures: [],       // [{ id, sequence, glyphKey, feature: 'liga'|'dlig'|'rlig', enabled: true }]
        positionalForms: [], // [{ id, baseKey, position: 'init'|'medi'|'fina'|'isol', glyphKey, enabled: true }]
        markAnchors: []      // [{ id, baseKey, anchorName: 'top'|'bottom'|'center', x, y, markKey }]
      };
    }
    const lay = cl.fontLayout;
    if (!Number.isFinite(lay.defaultAdvanceWidth)) lay.defaultAdvanceWidth = 600;
    if (!Number.isFinite(lay.defaultSideBearing)) lay.defaultSideBearing = 60;
    if (!Array.isArray(lay.kernPairs)) lay.kernPairs = [];
    if (!Array.isArray(lay.kernClasses)) lay.kernClasses = [];
    if (!Array.isArray(lay.ligatures)) lay.ligatures = [];
    if (!Array.isArray(lay.positionalForms)) lay.positionalForms = [];
    if (!Array.isArray(lay.markAnchors)) lay.markAnchors = [];
    return lay;
  }

  function computeGlyphMetrics(glyph, lay) {
    const geom = window.FontForgeGeometry;
    const bbox = geom?.getContoursBoundingBox?.(glyph?.contours || []) || {
      xMin: 0,
      xMax: 0,
      width: 0
    };
    const lsb = Number.isFinite(glyph?.lsb) ? glyph.lsb : lay.defaultSideBearing;
    const hasContours = bbox.width > 0;
    const advanceWidth = Number.isFinite(glyph?.advanceWidth)
      ? glyph.advanceWidth
      : hasContours
      ? Math.max(240, bbox.width + lsb * 2)
      : lay.defaultAdvanceWidth;
    const rsb = hasContours ? Math.round(advanceWidth - (lsb + bbox.width)) : Math.round(advanceWidth - lsb);
    return { bbox, lsb, rsb, advanceWidth };
  }

  function autoSpaceGlyphs(cl, targetLsb = 65, targetRsb = 65) {
    const lay = ensureLayoutState(cl);
    const geom = window.FontForgeGeometry;
    for (const g of cl.glyphs || []) {
      const bbox = geom?.getContoursBoundingBox?.(g.contours || []) || { xMin: 0, xMax: 0, width: 0 };
      if (!bbox.width) continue;
      const shiftX = Math.round(targetLsb - bbox.xMin);
      if (shiftX !== 0 && Array.isArray(g.contours)) {
        g.contours = geom.transformContours(g.contours, { dx: shiftX, dy: 0 });
      }
      g.lsb = Math.round(targetLsb);
      g.advanceWidth = Math.max(220, Math.round(bbox.width + targetLsb + targetRsb));
    }
    window.StudioStore?.saveNow?.();
  }

  function getKerningValue(lay, leftKey, rightKey) {
    if (!lay || !leftKey || !rightKey) return 0;

    const pair = (lay.kernPairs || []).find(
      (p) => p.left === leftKey && p.right === rightKey
    );
    if (pair) return Number(pair.value) || 0;

    let total = 0;
    for (const kc of lay.kernClasses || []) {
      const inLeft = (kc.leftGlyphs || []).includes(leftKey);
      const inRight = (kc.rightGlyphs || []).includes(rightKey);
      if (inLeft && inRight) total += Number(kc.value) || 0;
    }
    return total;
  }

  function setKernPair(lay, left, right, value) {
    if (!left || !right) return;
    const val = Number(value) || 0;
    const idx = lay.kernPairs.findIndex((p) => p.left === left && p.right === right);
    if (val === 0 && idx >= 0) {
      lay.kernPairs.splice(idx, 1);
      return;
    }
    if (idx >= 0) lay.kernPairs[idx].value = val;
    else lay.kernPairs.push({ left, right, value: val });
  }

  function addKernClass(lay, spec) {
    const leftGlyphs = Array.isArray(spec.leftGlyphs)
      ? spec.leftGlyphs
      : String(spec.leftGlyphs || '').split(/[\s,]+/).filter(Boolean);
    const rightGlyphs = Array.isArray(spec.rightGlyphs)
      ? spec.rightGlyphs
      : String(spec.rightGlyphs || '').split(/[\s,]+/).filter(Boolean);
    if (!leftGlyphs.length || !rightGlyphs.length) return null;
    const item = {
      id: spec.id || `kc-${Date.now()}`,
      name: spec.name || `Class ${lay.kernClasses.length + 1}`,
      leftGlyphs,
      rightGlyphs,
      value: Number(spec.value) || 0
    };
    lay.kernClasses.push(item);
    return item;
  }

  function addLigature(lay, spec) {
    const seq = String(spec.sequence || '').trim();
    const glyphKey = String(spec.glyphKey || '').trim();
    if (!seq || !glyphKey) return null;
    const feature = ['liga', 'dlig', 'rlig'].includes(spec.feature) ? spec.feature : 'liga';
    const item = {
      id: spec.id || `lig-${Date.now()}`,
      sequence: seq,
      glyphKey,
      feature,
      enabled: spec.enabled !== false
    };
    lay.ligatures.push(item);
    return item;
  }

  function setPositionalForm(lay, baseKey, position, glyphKey) {
    if (!baseKey || !position || !glyphKey) return null;
    const pos = ['init', 'medi', 'fina', 'isol'].includes(position) ? position : 'isol';
    const idx = lay.positionalForms.findIndex((p) => p.baseKey === baseKey && p.position === pos);
    const item = {
      id: idx >= 0 ? lay.positionalForms[idx].id : `pf-${Date.now()}`,
      baseKey,
      position: pos,
      glyphKey,
      enabled: true
    };
    if (idx >= 0) lay.positionalForms[idx] = item;
    else lay.positionalForms.push(item);
    return item;
  }

  function syncPositionVariantsFromGlyphs(cl) {
    const lay = ensureLayoutState(cl);
    for (const g of cl.glyphs || []) {
      if (!g.translit || !g.positionVariants) continue;
      for (const pos of ['init', 'medi', 'fina', 'isol']) {
        const pv = g.positionVariants[pos];
        if (pv && Array.isArray(pv.contours) && pv.contours.length) {
          setPositionalForm(lay, g.translit, pos, `${g.translit}.${pos}`);
        }
      }
    }
  }

  function shapeTextForPreview(cl, text, opts = {}) {
    const lay = ensureLayoutState(cl);
    syncPositionVariantsFromGlyphs(cl);

    const useLiga = opts.liga !== false;
    const useDlig = opts.dlig !== false;
    const usePos = opts.positional !== false;
    const throughCfg = window.FontForgeGeometry?.ensureThroughLineConfig?.(cl) || { mode: 'none' };

    const activeLigs = (lay.ligatures || [])
      .filter((l) => l.enabled !== false && ((l.feature === 'liga' && useLiga) || (l.feature === 'dlig' && useDlig) || l.feature === 'rlig'))
      .sort((a, b) => b.sequence.length - a.sequence.length);

    const tokens = [];
    let i = 0;
    const src = String(text || '');
    while (i < src.length) {
      let matchedLig = null;
      for (const lig of activeLigs) {
        if (src.startsWith(lig.sequence, i)) {
          matchedLig = lig;
          break;
        }
      }
      if (matchedLig) {
        tokens.push({ ch: matchedLig.sequence, glyphKey: matchedLig.glyphKey, kind: `lig:${matchedLig.feature}` });
        i += matchedLig.sequence.length;
      } else {
        const ch = src[i];
        tokens.push({ ch, glyphKey: ch, kind: 'base' });
        i += 1;
      }
    }

    if (usePos) {
      const posMap = new Map();
      for (const pf of lay.positionalForms || []) {
        if (pf.enabled !== false) posMap.set(`${pf.baseKey}|${pf.position}`, pf.glyphKey);
      }
      for (let k = 0; k < tokens.length; k++) {
        if (tokens[k].kind !== 'base' || /\s/.test(tokens[k].ch)) continue;
        const prevIsWord = k > 0 && !/\s/.test(tokens[k - 1].ch);
        const nextIsWord = k + 1 < tokens.length && !/\s/.test(tokens[k + 1].ch);
        const slot = !prevIsWord && !nextIsWord ? 'isol' : !prevIsWord ? 'init' : !nextIsWord ? 'fina' : 'medi';
        const hit = posMap.get(`${tokens[k].ch}|${slot}`);
        if (hit) {
          tokens[k].glyphKey = hit;
          tokens[k].kind = `pos:${slot}`;
        }
      }
    }

    if (throughCfg.mode && throughCfg.mode !== 'none' && throughCfg.connectAcrossWord !== false) {
      for (const tok of tokens) {
        if (!/\s/.test(tok.ch)) tok.throughLine = throughCfg.mode;
      }
    }

    return tokens;
  }

  function renderMetricsAndLayoutPanel(container, cl, callbacks = {}) {
    if (!container || !cl) return;
    const lay = ensureLayoutState(cl);
    const glyphs = Array.isArray(cl.glyphs) ? cl.glyphs : [];
    const keys = glyphs.map((g) => g.translit).filter(Boolean);

    const draw = () => {
      container.innerHTML = `
        <div class="card" style="border-left:4px solid #0284c7;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">📏 FontForge Metrics Window & Auto-Spacing</h3>
              <div style="font-size:11.5px;color:var(--muted);">Configure per-glyph LSB, RSB, and advance widths (1000 UPM).</div>
            </div>
            <div class="row" style="gap:6px;">
              <label style="font-size:11.5px;">Default Adv: <input id="fm-def-adv" type="number" value="${lay.defaultAdvanceWidth}" style="width:70px;" /></label>
              <button type="button" class="btn secondary" id="fm-autospace">⚖️ Auto-Space All Glyphs</button>
            </div>
          </div>

          <div style="max-height:220px;overflow:auto;">
            <table>
              <thead>
                <tr><th>Glyph</th><th>BBox W</th><th>LSB</th><th>RSB</th><th>Advance Width</th><th>Action</th></tr>
              </thead>
              <tbody>
                ${
                  glyphs.length
                    ? glyphs
                        .map((g, idx) => {
                          const m = computeGlyphMetrics(g, lay);
                          return `<tr>
                            <td class="mono"><strong>${escapeHtml(g.translit || '?')}</strong></td>
                            <td class="mono">${m.bbox.width}</td>
                            <td><input class="fm-lsb mono" data-i="${idx}" type="number" value="${m.lsb}" style="width:72px;" /></td>
                            <td class="mono">${m.rsb}</td>
                            <td><input class="fm-adv mono" data-i="${idx}" type="number" value="${m.advanceWidth}" style="width:82px;" /></td>
                            <td><button type="button" class="btn ghost fm-reset-g" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">Auto</button></td>
                          </tr>`;
                        })
                        .join('')
                    : '<tr><td colspan="6" style="color:var(--muted);text-align:center;">No glyphs in font yet.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="grid-2" style="align-items:start;">
          <div class="card" style="border-left:4px solid #7c3aed;">
            <h3 style="margin-top:0;">↔️ Kerning Pairs & Classes (GPOS)</h3>
            <div class="row" style="gap:5px;margin-bottom:8px;">
              <select id="fm-kp-l" class="mono">${keys.map((k) => `<option>${escapeHtml(k)}</option>`).join('')}</select>
              <select id="fm-kp-r" class="mono">${keys.map((k) => `<option>${escapeHtml(k)}</option>`).join('')}</select>
              <input id="fm-kp-v" type="number" value="-60" style="width:76px;" />
              <button type="button" class="btn" id="fm-kp-add">+ Pair</button>
            </div>
            <div style="max-height:130px;overflow:auto;margin-bottom:10px;">
              ${(lay.kernPairs || [])
                .map(
                  (p, i) => `<div class="row" style="justify-content:space-between;font-size:12px;margin-bottom:3px;">
                    <span class="mono"><strong>${escapeHtml(p.left)}</strong> + <strong>${escapeHtml(p.right)}</strong> → ${p.value}</span>
                    <button type="button" class="btn danger fm-kp-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>`
                )
                .join('') || '<div style="font-size:11.5px;color:var(--muted);">No pairwise kerning overrides.</div>'}
            </div>

            <div class="row" style="gap:5px;margin-bottom:6px;">
              <input id="fm-kc-name" placeholder="Class name" style="width:105px;" />
              <input id="fm-kc-l" class="mono" placeholder="Left glyphs (a,o,e)" style="flex:1;" />
              <input id="fm-kc-r" class="mono" placeholder="Right glyphs (v,w,y)" style="flex:1;" />
              <input id="fm-kc-v" type="number" value="-50" style="width:68px;" />
              <button type="button" class="btn secondary" id="fm-kc-add">+ Class</button>
            </div>
            <div>
              ${(lay.kernClasses || [])
                .map(
                  (kc, i) => `<div class="row" style="justify-content:space-between;font-size:11.5px;margin-bottom:3px;">
                    <span class="mono"><strong>${escapeHtml(kc.name)}</strong>: [${escapeHtml(kc.leftGlyphs.join(','))}] × [${escapeHtml(kc.rightGlyphs.join(','))}] = ${kc.value}</span>
                    <button type="button" class="btn danger fm-kc-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>`
                )
                .join('') || ''}
            </div>
          </div>

          <div class="card" style="border-left:4px solid #10b981;">
            <h3 style="margin-top:0;">🔗 OpenType Ligatures & Positional Forms (GSUB)</h3>
            <div class="row" style="gap:5px;margin-bottom:8px;">
              <input id="fm-lig-seq" class="mono" placeholder="Seq (e.g. th, fi)" style="width:95px;" />
              <input id="fm-lig-key" class="mono" placeholder="Glyph key" style="width:90px;" />
              <select id="fm-lig-feat">
                <option value="liga">liga</option>
                <option value="dlig">dlig</option>
                <option value="rlig">rlig</option>
              </select>
              <button type="button" class="btn" id="fm-lig-add">+ Ligature</button>
            </div>
            <div style="max-height:110px;overflow:auto;margin-bottom:10px;">
              ${(lay.ligatures || [])
                .map(
                  (l, i) => `<div class="row" style="justify-content:space-between;font-size:12px;margin-bottom:3px;">
                    <span class="mono"><span class="pill">${escapeHtml(l.feature)}</span> "${escapeHtml(l.sequence)}" → ${escapeHtml(l.glyphKey)}</span>
                    <button type="button" class="btn danger fm-lig-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>`
                )
                .join('') || '<div style="font-size:11.5px;color:var(--muted);">No ligatures defined yet.</div>'}
            </div>

            <div class="row" style="gap:5px;margin-bottom:6px;">
              <input id="fm-pf-base" class="mono" placeholder="Base" style="width:65px;" />
              <select id="fm-pf-pos">
                <option value="init">init</option>
                <option value="medi">medi</option>
                <option value="fina">fina</option>
                <option value="isol">isol</option>
              </select>
              <input id="fm-pf-key" class="mono" placeholder="Form glyph key" style="flex:1;" />
              <button type="button" class="btn secondary" id="fm-pf-add">+ Pos Form</button>
            </div>
            <div>
              ${(lay.positionalForms || [])
                .map(
                  (pf, i) => `<div class="row" style="justify-content:space-between;font-size:11.5px;margin-bottom:3px;">
                    <span class="mono"><strong>${escapeHtml(pf.baseKey)}</strong> [${escapeHtml(pf.position)}] → ${escapeHtml(pf.glyphKey)}</span>
                    <button type="button" class="btn danger fm-pf-del" data-i="${i}" style="padding:1px 6px;font-size:10px;">×</button>
                  </div>`
                )
                .join('') || ''}
            </div>
          </div>
        </div>
      `;

      container.querySelector('#fm-def-adv').onchange = (e) => { lay.defaultAdvanceWidth = Number(e.target.value) || 600; window.StudioStore?.saveNow?.(); };
      container.querySelector('#fm-autospace').onclick = () => { autoSpaceGlyphs(cl); callbacks.onLayoutChanged?.(); draw(); };

      container.querySelectorAll('.fm-lsb').forEach((inp) => {
        inp.onchange = () => { glyphs[Number(inp.dataset.i)].lsb = Number(inp.value) || 0; window.StudioStore?.saveNow?.(); draw(); };
      });
      container.querySelectorAll('.fm-adv').forEach((inp) => {
        inp.onchange = () => { glyphs[Number(inp.dataset.i)].advanceWidth = Number(inp.value) || 500; window.StudioStore?.saveNow?.(); draw(); };
      });
      container.querySelectorAll('.fm-reset-g').forEach((btn) => {
        btn.onclick = () => { const g = glyphs[Number(btn.dataset.i)]; delete g.lsb; delete g.advanceWidth; window.StudioStore?.saveNow?.(); draw(); };
      });

      container.querySelector('#fm-kp-add')?.addEventListener('click', () => {
        setKernPair(lay, container.querySelector('#fm-kp-l').value, container.querySelector('#fm-kp-r').value, container.querySelector('#fm-kp-v').value);
        window.StudioStore?.saveNow?.();
        callbacks.onLayoutChanged?.();
        draw();
      });
      container.querySelectorAll('.fm-kp-del').forEach((btn) => {
        btn.onclick = () => { lay.kernPairs.splice(Number(btn.dataset.i), 1); window.StudioStore?.saveNow?.(); callbacks.onLayoutChanged?.(); draw(); };
      });

      container.querySelector('#fm-kc-add').onclick = () => {
        addKernClass(lay, {
          name: container.querySelector('#fm-kc-name').value.trim(),
          leftGlyphs: container.querySelector('#fm-kc-l').value,
          rightGlyphs: container.querySelector('#fm-kc-r').value,
          value: container.querySelector('#fm-kc-v').value
        });
        window.StudioStore?.saveNow?.();
        callbacks.onLayoutChanged?.();
        draw();
      };
      container.querySelectorAll('.fm-kc-del').forEach((btn) => {
        btn.onclick = () => { lay.kernClasses.splice(Number(btn.dataset.i), 1); window.StudioStore?.saveNow?.(); callbacks.onLayoutChanged?.(); draw(); };
      });

      container.querySelector('#fm-lig-add').onclick = () => {
        addLigature(lay, {
          sequence: container.querySelector('#fm-lig-seq').value,
          glyphKey: container.querySelector('#fm-lig-key').value,
          feature: container.querySelector('#fm-lig-feat').value
        });
        window.StudioStore?.saveNow?.();
        callbacks.onLayoutChanged?.();
        draw();
      };
      container.querySelectorAll('.fm-lig-del').forEach((btn) => {
        btn.onclick = () => { lay.ligatures.splice(Number(btn.dataset.i), 1); window.StudioStore?.saveNow?.(); callbacks.onLayoutChanged?.(); draw(); };
      });

      container.querySelector('#fm-pf-add').onclick = () => {
        setPositionalForm(lay, container.querySelector('#fm-pf-base').value.trim(), container.querySelector('#fm-pf-pos').value, container.querySelector('#fm-pf-key').value.trim());
        window.StudioStore?.saveNow?.();
        callbacks.onLayoutChanged?.();
        draw();
      };
      container.querySelectorAll('.fm-pf-del').forEach((btn) => {
        btn.onclick = () => { lay.positionalForms.splice(Number(btn.dataset.i), 1); window.StudioStore?.saveNow?.(); callbacks.onLayoutChanged?.(); draw(); };
      });
    };

    draw();
  }

  return {
    ensureLayoutState,
    computeGlyphMetrics,
    autoSpaceGlyphs,
    getKerningValue,
    setKernPair,
    addKernClass,
    addLigature,
    setPositionalForm,
    syncPositionVariantsFromGlyphs,
    shapeTextForPreview,
    renderMetricsAndLayoutPanel
  };
})();