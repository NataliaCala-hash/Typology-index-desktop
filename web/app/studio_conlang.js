// web/app/studio_conlang.js
// Constructed Language Studio: Sketch & Genealogy, Typological Features, Pragmatics/Semiotics,
// Lexicon, Documents, Spreadsheets, AND Formal OpenType (.otf) Font Creator with
// Standardized Typographic Transformation (Times New Roman, Naveid Arabic, Tinta Arabic)
// & Auto-Rotating Penmanship Guides (Top, Dashed Midline, Bottom/Baseline).
window.StudioConlang = (() => {
  let activeConlangId = null;
  let activeTab = 'sketch';
  let activeSpreadsheetId = null;
  let opentypeLoadPromise = null;
  const compiledFontCache = new Map();

  // Standardized 260x260 Canvas Penmanship Metrics
  // Horizontal: Top=46, Midline=118, Baseline=190, Descender=236
  // Vertical (rotated 90°): Left=46, Center Spine=130, Right=214, Top/Bottom Joins=26/234
  const METRICS = {
    canvasSize: 260,
    topY: 46,
    midY: 118,
    baseY: 190,
    descY: 236,
    leftX: 46,
    spineX: 130,
    rightX: 214,
    vTopY: 26,
    vBotY: 234
  };

  function ensureOpenTypeLoaded() {
    if (window.opentype) return Promise.resolve(window.opentype);
    if (opentypeLoadPromise) return opentypeLoadPromise;
    opentypeLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/opentype.js@1.3.4/dist/opentype.min.js';
      script.onload = () => resolve(window.opentype);
      script.onerror = () => {
        opentypeLoadPromise = null;
        reject(new Error('Could not load opentype.js font compiler. Check internet connection.'));
      };
      document.head.appendChild(script);
    });
    return opentypeLoadPromise;
  }

  function ensureConlangArrays(cl) {
    if (!Array.isArray(cl.assignedFeatures)) cl.assignedFeatures = [];
    if (!Array.isArray(cl.assignedSemiotics)) cl.assignedSemiotics = [];
    if (!Array.isArray(cl.lexicon)) cl.lexicon = [];
    if (!Array.isArray(cl.documents)) cl.documents = [];
    if (!Array.isArray(cl.spreadsheets)) cl.spreadsheets = [];
    if (!Array.isArray(cl.glyphs)) cl.glyphs = [];
    if (!cl.phonologySummary) cl.phonologySummary = '';
    if (!cl.morphosyntaxSummary) cl.morphosyntaxSummary = '';
    if (!cl.scriptConfig || typeof cl.scriptConfig !== 'object') {
      cl.scriptConfig = {
        direction: 'horizontal-ltr',
        fontStyle: 'times', // 'times' | 'naveid' | 'tinta' | 'raw'
        glyphSize: 56,
        glyphGap: 4,
        guideMode: 'auto-penmanship', // 'auto-penmanship' | 'grid' | 'none'
        autoStandardize: true,
        scanThreshold: 175,
        sampleText: ''
      };
    }
    if (!cl.scriptConfig.fontStyle) cl.scriptConfig.fontStyle = 'times';
    if (!cl.scriptConfig.guideMode) cl.scriptConfig.guideMode = 'auto-penmanship';
    if (cl.scriptConfig.autoStandardize === undefined) cl.scriptConfig.autoStandardize = true;
    if (cl.scriptConfig.scanThreshold === undefined) cl.scriptConfig.scanThreshold = 175;
  }

  function isVerticalDir(dir) {
    return dir === 'vertical-lr' || dir === 'vertical-rl';
  }

  // ==================== STANDARDIZED TYPOGRAPHIC GEOMETRY ENGINE ====================
  function perpDist(pt, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
  }

  // Douglas-Peucker simplification removes hand jitter while preserving corners & curves
  function douglasPeucker(pts, epsilon = 2.6) {
    if (pts.length <= 2) return pts;
    let maxD = 0;
    let idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = perpDist(pts[i], pts[0], pts[pts.length - 1]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > epsilon) {
      const left = douglasPeucker(pts.slice(0, idx + 1), epsilon);
      const right = douglasPeucker(pts.slice(idx), epsilon);
      return [...left.slice(0, -1), ...right];
    }
    return [pts[0], pts[pts.length - 1]];
  }

  // Catmull-Rom spline interpolation for smooth, publication-grade typographic curves
  function sampleCatmullRom(pts, segmentsPerSpan = 8) {
    if (pts.length < 2) return pts;
    if (pts.length === 2) {
      const out = [];
      for (let i = 0; i <= segmentsPerSpan; i++) {
        const t = i / segmentsPerSpan;
        out.push({ x: pts[0].x + (pts[1].x - pts[0].x) * t, y: pts[0].y + (pts[1].y - pts[0].y) * t });
      }
      return out;
    }

    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < segmentsPerSpan; s++) {
        const t = s / segmentsPerSpan;
        const t2 = t * t;
        const t3 = t2 * t;
        const x =
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        const y =
          0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
        out.push({ x, y });
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // Gently snap endpoints to penmanship guide lines & straighten near-plumb stems
  function standardizeStrokePoints(rawPts, direction, enableStandardize = true) {
    if (!rawPts || rawPts.length < 2) return rawPts || [];
    let pts = douglasPeucker(rawPts, enableStandardize ? 3.2 : 1.5);

    if (enableStandardize && pts.length >= 2) {
      const vertical = isVerticalDir(direction);
      const snapTol = 11;

      // 1. Snap start/end points near guide lines
      const snapPoint = (p) => {
        const q = { x: p.x, y: p.y };
        if (vertical) {
          for (const gx of [METRICS.leftX, METRICS.spineX, METRICS.rightX]) {
            if (Math.abs(q.x - gx) <= snapTol) { q.x = gx; break; }
          }
          for (const gy of [METRICS.vTopY, METRICS.vBotY]) {
            if (Math.abs(q.y - gy) <= snapTol) { q.y = gy; break; }
          }
        } else {
          for (const gy of [METRICS.topY, METRICS.midY, METRICS.baseY, METRICS.descY]) {
            if (Math.abs(q.y - gy) <= snapTol) { q.y = gy; break; }
          }
        }
        return q;
      };

      pts = pts.map((p, idx) => (idx === 0 || idx === pts.length - 1 ? snapPoint(p) : { x: p.x, y: p.y }));

      // 2. Straighten near-vertical or near-horizontal straight stems (within 8 degrees)
      if (pts.length === 2) {
        const dx = pts[1].x - pts[0].x;
        const dy = pts[1].y - pts[0].y;
        const len = Math.hypot(dx, dy);
        if (len > 22) {
          const deg = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
          if (Math.abs(deg - 90) < 8) {
            const avgX = (pts[0].x + pts[1].x) / 2;
            pts[0].x = avgX;
            pts[1].x = avgX;
          } else if (deg < 8 || Math.abs(deg - 180) < 8) {
            const avgY = (pts[0].y + pts[1].y) / 2;
            pts[0].y = avgY;
            pts[1].y = avgY;
          }
        }
      }
    }

    return sampleCatmullRom(pts, 7);
  }

  function drawStyledStroke(ctx, st, styleKey, direction, autoStandardize, forExport = false) {
    if (!st.points || !st.points.length) return;
    ctx.save();

    if (st.tool === 'eraser') {
      ctx.globalCompositeOperation = forExport ? 'destination-out' : 'source-over';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = st.size * 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(st.points[0].x, st.points[0].y);
      for (let i = 1; i < st.points.length; i++) ctx.lineTo(st.points[i].x, st.points[i].y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const color = st.color || '#0f172a';
    const baseSize = Math.max(4, Number(st.size) || 8);

    if (styleKey === 'raw') {
      ctx.strokeStyle = color;
      ctx.lineWidth = baseSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(st.points[0].x, st.points[0].y);
      for (let i = 1; i < st.points.length; i++) ctx.lineTo(st.points[i].x, st.points[i].y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const pts = standardizeStrokePoints(st.points, direction, autoStandardize);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;

    if (pts.length === 1) {
      const p = pts[0];
      const r = baseSize * 0.85;
      if (styleKey === 'naveid' || styleKey === 'tinta') {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r);
        ctx.lineTo(p.x + r, p.y);
        ctx.lineTo(p.x, p.y + r);
        ctx.lineTo(p.x - r, p.y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (styleKey === 'times') {
      // TIMES NEW ROMAN: High-contrast vertical stress + symmetrical bracketed serifs on vertical/diagonal ends
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const len = Math.hypot(dx, dy) || 1;
        const angle = Math.atan2(dy, dx);
        const stress = Math.pow(Math.abs(Math.sin(angle)), 1.25);
        const w = baseSize * (0.34 + 1.12 * stress);
        const nx = (-dy / len) * (w / 2);
        const ny = (dx / len) * (w / 2);

        ctx.beginPath();
        ctx.moveTo(p0.x + nx, p0.y + ny);
        ctx.lineTo(p1.x + nx, p1.y + ny);
        ctx.lineTo(p1.x - nx, p1.y - ny);
        ctx.lineTo(p0.x - nx, p0.y - ny);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p0.x, p0.y, w / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      const drawBracketedSerif = (endPt, neighborPt) => {
        const dx = endPt.x - neighborPt.x;
        const dy = endPt.y - neighborPt.y;
        const len = Math.hypot(dx, dy) || 1;
        // Only apply classical serifs on vertical or diagonal stems (not flat horizontal crossbars)
        if (Math.abs(dy / len) < 0.45) return;
        const ux = dx / len;
        const uy = dy / len;
        const px = -uy;
        const py = ux;
        const serifHalfLen = baseSize * 1.45;
        const serifThick = Math.max(2.0, baseSize * 0.3);

        ctx.beginPath();
        ctx.moveTo(endPt.x + px * serifHalfLen, endPt.y + py * serifHalfLen);
        ctx.lineTo(endPt.x - px * serifHalfLen, endPt.y - py * serifHalfLen);
        ctx.lineTo(endPt.x - px * serifHalfLen - ux * serifThick, endPt.y - py * serifHalfLen - uy * serifThick);
        ctx.lineTo(endPt.x - ux * (serifThick * 2.4), endPt.y - uy * (serifThick * 2.4));
        ctx.lineTo(endPt.x + px * serifHalfLen - ux * serifThick, endPt.y + py * serifHalfLen - uy * serifThick);
        ctx.closePath();
        ctx.fill();
      };

      if (pts.length >= 5) {
        drawBracketedSerif(pts[0], pts[Math.min(4, pts.length - 1)]);
        drawBracketedSerif(pts[pts.length - 1], pts[Math.max(0, pts.length - 5)]);
      }
    } else if (styleKey === 'naveid') {
      // NAVEID ARABIC: Modern geometric 35° qalam ribbon with clean chiseled terminals
      const nibAngle = (35 * Math.PI) / 180;
      const halfNib = baseSize * 0.92;
      const rx = Math.cos(nibAngle) * halfNib;
      const ry = -Math.sin(nibAngle) * halfNib;

      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        ctx.beginPath();
        ctx.moveTo(p0.x - rx, p0.y - ry);
        ctx.lineTo(p0.x + rx, p0.y + ry);
        ctx.lineTo(p1.x + rx, p1.y + ry);
        ctx.lineTo(p1.x - rx, p1.y - ry);
        ctx.closePath();
        ctx.fill();
      }
    } else if (styleKey === 'tinta') {
      // TINTA ARABIC: Fluid 52° ink-brush with smooth mid-stroke swell & tapered entry/exit finials
      const nibAngle = (52 * Math.PI) / 180;
      const total = pts.length - 1;

      for (let i = 0; i < total; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const t0 = i / total;
        const t1 = (i + 1) / total;
        const taper = (t) => {
          if (t < 0.16) return 0.26 + (t / 0.16) * 0.94;
          if (t > 0.84) return 0.26 + ((1 - t) / 0.16) * 0.94;
          return 1.2 + 0.26 * Math.sin(t * Math.PI);
        };
        const r0 = baseSize * 0.88 * taper(t0);
        const r1 = baseSize * 0.88 * taper(t1);
        const rx0 = Math.cos(nibAngle) * r0;
        const ry0 = -Math.sin(nibAngle) * r0;
        const rx1 = Math.cos(nibAngle) * r1;
        const ry1 = -Math.sin(nibAngle) * r1;

        ctx.beginPath();
        ctx.moveTo(p0.x - rx0, p0.y - ry0);
        ctx.lineTo(p0.x + rx0, p0.y + ry0);
        ctx.lineTo(p1.x + rx1, p1.y + ry1);
        ctx.lineTo(p1.x - rx1, p1.y - ry1);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function renderGlyphStrokesToDataUrl(strokes, styleKey, direction, autoStandardize) {
    const off = document.createElement('canvas');
    off.width = METRICS.canvasSize;
    off.height = METRICS.canvasSize;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, off.width, off.height);
    for (const st of strokes || []) {
      drawStyledStroke(octx, st, styleKey, direction, autoStandardize, true);
    }
    return off.toDataURL('image/png');
  }

  // ==================== PROPORTIONAL OPENTYPE CONTOUR TRACER ====================
  function loadImageAsync(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  async function vectorizeGlyphImageToOpenTypePath(dataUrl, opentypeLib, threshold = 175, direction = 'horizontal-ltr') {
    const img = await loadImageAsync(dataUrl);
    const N = 96;
    const off = document.createElement('canvas');
    off.width = N;
    off.height = N;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, N, N);
    octx.drawImage(img, 0, 0, N, N);
    const data = octx.getImageData(0, 0, N, N).data;

    const grid = Array.from({ length: N }, () => new Uint8Array(N));
    let minX = N, maxX = -1;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const idx = (y * N + x) * 4;
        const a = data[idx + 3];
        if (a < 40) continue;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < threshold) {
          grid[y][x] = 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }

    const path = new opentypeLib.Path();
    if (maxX < minX) return { path, advanceWidth: 500 };

    const adj = new Map();
    const addEdge = (x1, y1, x2, y2) => {
      const key = `${x1},${y1}`;
      if (!adj.has(key)) adj.set(key, []);
      adj.get(key).push({ x1, y1, x2, y2, used: false });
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

    const loops = [];
    for (const edgeList of adj.values()) {
      for (const startEdge of edgeList) {
        if (startEdge.used) continue;
        const pts = [{ x: startEdge.x1, y: startEdge.y1 }];
        let cur = startEdge;
        while (cur && !cur.used) {
          cur.used = true;
          pts.push({ x: cur.x2, y: cur.y2 });
          const nextList = adj.get(`${cur.x2},${cur.y2}`) || [];
          cur = nextList.find((e) => !e.used) || null;
        }
        if (pts.length > 3) {
          pts.pop();
          loops.push(pts);
        }
      }
    }

    const simplifyLoop = (pts) => {
      const out = [];
      const len = pts.length;
      for (let i = 0; i < len; i++) {
        const p0 = pts[(i - 1 + len) % len];
        const p1 = pts[i];
        const p2 = pts[(i + 1) % len];
        const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
        if (cross !== 0) out.push(p1);
      }
      return out;
    };

    const smoothLoop = (pts, passes = 2) => {
      let cur = pts;
      for (let p = 0; p < passes; p++) {
        if (cur.length < 4) return cur;
        const out = [];
        const len = cur.length;
        for (let i = 0; i < len; i++) {
          const a = cur[i];
          const b = cur[(i + 1) % len];
          out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
          out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
        }
        cur = out;
      }
      return cur;
    };

    // Map canvas penmanship lines directly to exact OpenType vertical metrics:
    // Horizontal: baseY (190/260) -> y=0, topY (46/260) -> y=760, descY (236/260) -> y=-240
    const vertical = isVerticalDir(direction);
    const scale = vertical ? 920 / N : (760 / (METRICS.baseY - METRICS.topY)) * (METRICS.canvasSize / N);
    const baselineInGrid = (METRICS.baseY / METRICS.canvasSize) * N;
    const xShift = vertical ? (1000 - (maxX - minX + 1) * scale) / 2 - minX * scale : 55 - minX * scale;

    for (const rawLoop of loops) {
      const simp = simplifyLoop(rawLoop);
      if (simp.length < 3) continue;
      const smoothed = smoothLoop(simp, 2);
      smoothed.forEach((pt, i) => {
        const fx = Math.round(xShift + pt.x * scale);
        const fy = vertical
          ? Math.round(800 - pt.y * scale)
          : Math.round((baselineInGrid - pt.y) * scale);
        if (i === 0) path.moveTo(fx, fy);
        else path.lineTo(fx, fy);
      });
      path.close();
    }

    const advanceWidth = vertical
      ? 1000
      : Math.max(300, Math.min(1000, Math.round((maxX - minX + 1) * scale + 110)));
    return { path, advanceWidth };
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  async function compileAndLoadConlangFont(cl) {
    const opentypeLib = await ensureOpenTypeLoaded();
    const threshold = Number(cl.scriptConfig?.scanThreshold ?? 175);
    const styleKey = cl.scriptConfig?.fontStyle || 'times';
    const dir = cl.scriptConfig?.direction || 'horizontal-ltr';
    const autoStd = cl.scriptConfig?.autoStandardize !== false;

    const notdefGlyph = new opentypeLib.Glyph({
      name: '.notdef',
      unicode: 0,
      advanceWidth: 600,
      path: new opentypeLib.Path()
    });

    const spaceGlyph = new opentypeLib.Glyph({
      name: 'space',
      unicode: 32,
      advanceWidth: 360,
      path: new opentypeLib.Path()
    });

    const fontGlyphs = [notdefGlyph, spaceGlyph];
    const usedUnicodes = new Set([0, 32]);

    for (let i = 0; i < (cl.glyphs || []).length; i++) {
      const g = cl.glyphs[i];
      if (!g.translit) continue;

      if (Array.isArray(g.strokes) && g.strokes.length) {
        g.dataUrl = renderGlyphStrokesToDataUrl(g.strokes, styleKey, dir, autoStd);
      }
      if (!g.dataUrl) continue;

      const cp = g.translit.codePointAt(0);
      if (!cp || usedUnicodes.has(cp)) continue;
      usedUnicodes.add(cp);

      const { path, advanceWidth } = await vectorizeGlyphImageToOpenTypePath(g.dataUrl, opentypeLib, threshold, dir);
      fontGlyphs.push(
        new opentypeLib.Glyph({
          name: `uni${cp.toString(16).toUpperCase().padStart(4, '0')}`,
          unicode: cp,
          advanceWidth,
          path
        })
      );
    }

    const safeFamily = `ConlangFont_${cl.id.replace(/[^a-zA-Z0-9]/g, '')}_${styleKey}_${Date.now()}`;
    const font = new opentypeLib.Font({
      familyName: `${(cl.name || 'ConlangScript').replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'ConlangScript'} ${styleKey}`,
      styleName: 'Regular',
      unitsPerEm: 1000,
      ascender: 800,
      descender: -240,
      glyphs: fontGlyphs
    });

    const buffer = font.toArrayBuffer();
    const base64 = arrayBufferToBase64(buffer);

    const face = new FontFace(safeFamily, buffer);
    await face.load();
    document.fonts.add(face);

    const entry = {
      fontFamily: safeFamily,
      styleKey,
      direction: dir,
      buffer,
      base64,
      glyphCount: fontGlyphs.length - 2
    };
    compiledFontCache.set(cl.id, entry);
    return entry;
  }

  function createLinkedSpreadsheetForFeature(cl, featureObj) {
    ensureConlangArrays(cl);
    const shortTitle = featureObj.name.replace(/^WALS\s+\d+[A-Z]?:\s*/i, '').slice(0, 36);
    const sheet = {
      id: `sheet-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: `${shortTitle} Paradigm`,
      linkedFeatureId: featureObj.id,
      rows: [
        ['Category / Environment', 'Form / Realization', 'Gloss / Function', 'Distribution / Notes', 'Example'],
        ['', '', '', '', ''],
        ['', '', '', '', '']
      ]
    };
    cl.spreadsheets.push(sheet);
    featureObj.linkedSheetId = sheet.id;
    return sheet;
  }

  function render(container) {
    const store = StudioStore.get();
    if (!store.conlangs.length) {
      store.conlangs.push({
        id: `conlang-${Date.now()}`,
        name: 'Proto-Conlang',
        genealogy: 'A priori / Typologically Grounded',
        phonologySummary: '(C)V(F/A) syllable template; sibilance & rounding harmonies.',
        morphosyntaxSummary: 'Polysynthetic VAU transitive order; proximate/obviative; switch-reference.',
        assignedFeatures: [],
        assignedSemiotics: [],
        lexicon: [],
        documents: [],
        spreadsheets: [],
        glyphs: []
      });
      StudioStore.saveNow();
    }

    if (!activeConlangId || !store.conlangs.some((c) => c.id === activeConlangId)) {
      activeConlangId = store.conlangs[0].id;
    }
    const cl = store.conlangs.find((c) => c.id === activeConlangId);
    ensureConlangArrays(cl);

    container.innerHTML = `
      <div class="row" style="margin-bottom:12px;">
        <select id="cl-sel">${store.conlangs.map((c) => `<option value="${c.id}" ${c.id === cl.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select>
        <input id="cl-name" value="${cl.name}" style="min-width:210px;font-weight:700;" />
        <button type="button" class="btn" id="cl-new">+ New Conlang</button>
        <button type="button" class="btn secondary" id="cl-save">Save Conlang</button>
      </div>
      <div class="subtabs">
        ${[
          ['sketch', 'Typological Sketch & Genealogy'],
          ['features', `Typological Features (${cl.assignedFeatures.length})`],
          ['semiotics', `🎭 Pragmatics, Social Norms & Semiotics (${cl.assignedSemiotics.length})`],
          ['lexicon', `Lexicon (${cl.lexicon.length})`],
          ['documents', 'Documents'],
          ['spreadsheets', `Spreadsheets (${cl.spreadsheets.length})`],
          ['script', `✍️ Font Creator & Glyph Scanner (${cl.glyphs.length})`],
          ['phonology', 'Phonology'],
          ['morphosyntax', 'Morphosyntax']
        ]
          .map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-ctab="${k}">${lbl}</button>`)
          .join('')}
      </div>
      <div id="cl-body"></div>
    `;

    container.querySelector('#cl-sel').onchange = (e) => { activeConlangId = e.target.value; activeSpreadsheetId = null; render(container); };
    container.querySelector('#cl-name').oninput = (e) => {
      cl.name = e.target.value;
      const opt = container.querySelector(`#cl-sel option[value="${cl.id}"]`);
      if (opt) opt.textContent = cl.name;
      StudioStore.commit();
    };
    container.querySelector('#cl-save').onclick = () => StudioStore.saveNow();
    container.querySelector('#cl-new').onclick = () => {
      const nc = {
        id: `conlang-${Date.now()}`,
        name: `Conlang ${store.conlangs.length + 1}`,
        genealogy: '',
        phonologySummary: '',
        morphosyntaxSummary: '',
        assignedFeatures: [],
        assignedSemiotics: [],
        lexicon: [],
        documents: [],
        spreadsheets: [],
        glyphs: []
      };
      store.conlangs.unshift(nc);
      activeConlangId = nc.id;
      StudioStore.saveNow();
      render(container);
    };
    container.querySelectorAll('[data-ctab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.ctab;
        render(container);
      };
    });

    const body = container.querySelector('#cl-body');

    if (activeTab === 'sketch') {
      body.innerHTML = `
        <div class="card">
          <div class="grid-2" style="margin-bottom:10px;">
            <label>Language Name <input id="sk-name" value="${cl.name}" style="width:100%;" /></label>
            <label>Genealogy / Areal Profile <input id="sk-gen" value="${cl.genealogy || ''}" style="width:100%;" /></label>
          </div>
          <label style="display:block;margin-bottom:10px;">Phonological Overview
            <textarea id="sk-phon" rows="4" style="width:100%;">${cl.phonologySummary || ''}</textarea>
          </label>
          <label style="display:block;">Morphosyntactic & Semantic Overview
            <textarea id="sk-morph" rows="5" style="width:100%;">${cl.morphosyntaxSummary || ''}</textarea>
          </label>
        </div>
      `;
      body.querySelector('#sk-name').oninput = (e) => { cl.name = e.target.value; StudioStore.commit(); };
      body.querySelector('#sk-gen').oninput = (e) => { cl.genealogy = e.target.value; StudioStore.commit(); };
      body.querySelector('#sk-phon').oninput = (e) => { cl.phonologySummary = e.target.value; StudioStore.commit(); };
      body.querySelector('#sk-morph').oninput = (e) => { cl.morphosyntaxSummary = e.target.value; StudioStore.commit(); };
    } else if (activeTab === 'features') {
      renderFeaturesTab(body, container, cl);
    } else if (activeTab === 'semiotics') {
      renderSemioticsTab(body, container, cl);
    } else if (activeTab === 'lexicon') {
      renderLexiconTab(body, cl);
    } else if (activeTab === 'documents') {
      StudioOffice.renderWordEditor(body, cl);
    } else if (activeTab === 'spreadsheets') {
      StudioOffice.renderExcelEditor(body, cl, activeSpreadsheetId);
    } else if (activeTab === 'script') {
      renderGlyphScannerTab(body, cl);
    } else if (activeTab === 'phonology') {
      body.innerHTML = `<div class="card"><h3>Phonemic Inventory, Harmony & Phonotactics</h3><textarea id="ph-ed" rows="12" style="width:100%;">${cl.phonologySummary || ''}</textarea></div>`;
      body.querySelector('#ph-ed').oninput = (e) => { cl.phonologySummary = e.target.value; StudioStore.commit(); };
    } else if (activeTab === 'morphosyntax') {
      body.innerHTML = `<div class="card"><h3>Morphosyntax, Alignment & Clause Structure</h3><textarea id="ms-ed" rows="12" style="width:100%;">${cl.morphosyntaxSummary || ''}</textarea></div>`;
      body.querySelector('#ms-ed').oninput = (e) => { cl.morphosyntaxSummary = e.target.value; StudioStore.commit(); };
    }
  }

  function renderFeaturesTab(body, outerContainer, cl) {
    const allFeatures = KnowledgeCatalog.BUILTIN_ENTITIES.filter((e) => e.kind === 'Linguistic Feature');
    const areas = ['All Fields', ...new Set(allFeatures.map((f) => f.area).filter(Boolean))];
    let areaFilter = 'All Fields';
    let searchFilter = '';

    body.innerHTML = `
      <div class="grid-2">
        <div class="card" style="max-height:74vh;overflow:auto;">
          <h3 style="margin-top:0;">Browse Typological Features by Field</h3>
          <div class="row" style="margin-bottom:10px;">
            <select id="ft-area-sel">${areas.map((a) => `<option>${a}</option>`).join('')}</select>
            <input id="ft-search" placeholder="Search phonetics, phonology, morphology, syntax..." style="flex:1;" />
          </div>
          <div id="ft-catalog-list"></div>
        </div>
        <div class="card" style="max-height:74vh;overflow:auto;">
          <h3 style="margin-top:0;">${cl.name} — Assigned Typological Profile (${cl.assignedFeatures.length})</h3>
          <div id="ft-assigned-list"></div>
        </div>
      </div>
    `;

    function drawCatalog() {
      const assignedIds = new Set(cl.assignedFeatures.map((f) => f.id));
      const filtered = allFeatures.filter((f) => {
        if (areaFilter !== 'All Fields' && f.area !== areaFilter) return false;
        if (searchFilter && !`${f.name} ${f.description} ${f.area}`.toLowerCase().includes(searchFilter)) return false;
        return true;
      });
      const host = body.querySelector('#ft-catalog-list');
      host.innerHTML = filtered
        .map((f) => {
          const isAdded = assignedIds.has(f.id);
          return `
            <div class="card" style="padding:10px;margin-bottom:8px;">
              <div class="row" style="justify-content:space-between;">
                <div><span class="pill">${f.area}</span> <strong>${f.name}</strong></div>
                <button type="button" class="btn ${isAdded ? 'secondary' : ''} add-feat-btn" data-fid="${f.id}" ${isAdded ? 'disabled' : ''}>${isAdded ? 'Added ✓' : '+ Add to Conlang'}</button>
              </div>
              <div style="font-size:12px;color:var(--muted);margin-top:4px;">${f.description}</div>
            </div>`;
        })
        .join('');
      host.querySelectorAll('.add-feat-btn').forEach((btn) => {
        btn.onclick = () => {
          const feat = allFeatures.find((x) => x.id === btn.dataset.fid);
          if (!feat) return;
          cl.assignedFeatures.unshift({ id: feat.id, name: feat.name, area: feat.area, value: 'Present', notes: '', linkedSheetId: '' });
          StudioStore.saveNow();
          drawCatalog();
          drawAssigned();
        };
      });
    }

    function drawAssigned() {
      const host = body.querySelector('#ft-assigned-list');
      if (!cl.assignedFeatures.length) {
        host.innerHTML = `<p style="color:var(--muted);">No features added yet.</p>`;
        return;
      }
      host.innerHTML = cl.assignedFeatures
        .map((af, idx) => {
          const linkedSheet = cl.spreadsheets.find((s) => s.id === af.linkedSheetId);
          return `
            <div class="card" style="padding:10px;margin-bottom:10px;border-left:4px solid #38bdf8;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <div><span class="pill">${af.area}</span> <strong>${af.name}</strong></div>
                <button type="button" class="btn danger rem-af-btn" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Remove</button>
              </div>
              <div class="grid-2" style="margin-bottom:6px;">
                <label style="font-size:12px;">Parameter Value <input class="af-val" data-i="${idx}" value="${(af.value || '').replace(/"/g, '"')}" style="width:100%;" /></label>
                <label style="font-size:12px;">Notes <input class="af-notes" data-i="${idx}" value="${(af.notes || '').replace(/"/g, '"')}" style="width:100%;" /></label>
              </div>
              <div class="row" style="justify-content:space-between;margin-top:6px;">
                <div class="row">
                  <select class="af-sheet-sel" data-i="${idx}">
                    <option value="">(None linked)</option>
                    ${cl.spreadsheets.map((s) => `<option value="${s.id}" ${s.id === af.linkedSheetId ? 'selected' : ''}>${s.title}</option>`).join('')}
                  </select>
                  <button type="button" class="btn ghost af-create-sheet" data-i="${idx}" style="padding:4px 8px;font-size:11.5px;">+ Create & Link Sheet</button>
                </div>
                ${linkedSheet ? `<button type="button" class="btn af-open-sheet" data-sid="${linkedSheet.id}" style="padding:4px 9px;font-size:11.5px;">Open Sheet →</button>` : ''}
              </div>
            </div>`;
        })
        .join('');
      host.querySelectorAll('.af-val').forEach((el) => (el.oninput = () => { cl.assignedFeatures[Number(el.dataset.i)].value = el.value; StudioStore.commit(); }));
      host.querySelectorAll('.af-notes').forEach((el) => (el.oninput = () => { cl.assignedFeatures[Number(el.dataset.i)].notes = el.value; StudioStore.commit(); }));
      host.querySelectorAll('.af-sheet-sel').forEach((sel) => { sel.onchange = () => { cl.assignedFeatures[Number(sel.dataset.i)].linkedSheetId = sel.value; StudioStore.saveNow(); drawAssigned(); }; });
      host.querySelectorAll('.af-create-sheet').forEach((btn) => {
        btn.onclick = () => {
          const sheet = createLinkedSpreadsheetForFeature(cl, cl.assignedFeatures[Number(btn.dataset.i)]);
          StudioStore.saveNow();
          activeSpreadsheetId = sheet.id;
          activeTab = 'spreadsheets';
          render(outerContainer);
        };
      });
      host.querySelectorAll('.af-open-sheet').forEach((btn) => { btn.onclick = () => { activeSpreadsheetId = btn.dataset.sid; activeTab = 'spreadsheets'; render(outerContainer); }; });
      host.querySelectorAll('.rem-af-btn').forEach((btn) => { btn.onclick = () => { cl.assignedFeatures.splice(Number(btn.dataset.i), 1); StudioStore.saveNow(); drawCatalog(); drawAssigned(); }; });
    }

    body.querySelector('#ft-area-sel').onchange = (e) => { areaFilter = e.target.value; drawCatalog(); };
    body.querySelector('#ft-search').oninput = (e) => { searchFilter = e.target.value.toLowerCase(); drawCatalog(); };
    drawCatalog();
    drawAssigned();
  }

  function renderSemioticsTab(body, outerContainer, cl) {
    const allSemiotics = KnowledgeCatalog.BUILTIN_ENTITIES.filter((e) => e.kind === 'Social Norm & Semiotics');
    const areas = ['All Domains', ...new Set(allSemiotics.map((s) => s.area).filter(Boolean))];
    let areaFilter = 'All Domains';
    let searchFilter = '';

    body.innerHTML = `
      <div class="grid-2">
        <div class="card" style="max-height:74vh;overflow:auto;">
          <h3 style="margin-top:0;">🎭 Social Norms, Cultural Behaviors & Semiotics Catalog</h3>
          <div class="row" style="margin-bottom:10px;">
            <select id="sm-area-sel">${areas.map((a) => `<option>${a}</option>`).join('')}</select>
            <input id="sm-search" placeholder="Search honorifics, taboo, Peircean icon/index..." style="flex:1;" />
          </div>
          <div id="sm-catalog-list"></div>
        </div>
        <div class="card" style="max-height:74vh;overflow:auto;">
          <h3 style="margin-top:0;">${cl.name} — Pragmatic & Socio-Semiotic Grammar (${cl.assignedSemiotics.length})</h3>
          <div id="sm-assigned-list"></div>
        </div>
      </div>
    `;

    function drawCatalog() {
      const assignedIds = new Set(cl.assignedSemiotics.map((s) => s.id));
      const filtered = allSemiotics.filter((s) => {
        if (areaFilter !== 'All Domains' && s.area !== areaFilter) return false;
        if (searchFilter && !`${s.name} ${s.description} ${s.area}`.toLowerCase().includes(searchFilter)) return false;
        return true;
      });
      const host = body.querySelector('#sm-catalog-list');
      host.innerHTML = filtered
        .map((s) => {
          const isAdded = assignedIds.has(s.id);
          return `
            <div class="card" style="padding:10px;margin-bottom:8px;">
              <div class="row" style="justify-content:space-between;">
                <div><span class="pill">${s.area}</span> <strong>${s.name}</strong></div>
                <button type="button" class="btn ${isAdded ? 'secondary' : ''} add-sem-btn" data-sid="${s.id}" ${isAdded ? 'disabled' : ''}>${isAdded ? 'Added ✓' : '+ Add to Conlang'}</button>
              </div>
              <div style="font-size:12px;color:var(--muted);margin-top:4px;">${s.description}</div>
            </div>`;
        })
        .join('');
      host.querySelectorAll('.add-sem-btn').forEach((btn) => {
        btn.onclick = () => {
          const item = allSemiotics.find((x) => x.id === btn.dataset.sid);
          if (!item) return;
          cl.assignedSemiotics.unshift({ id: item.id, name: item.name, area: item.area, realization: 'Grammaticalized / Lexicalized', notes: '' });
          StudioStore.saveNow();
          drawCatalog();
          drawAssigned();
        };
      });
    }

    function drawAssigned() {
      const host = body.querySelector('#sm-assigned-list');
      if (!cl.assignedSemiotics.length) {
        host.innerHTML = `<p style="color:var(--muted);">No social norms or semiotic conventions added yet.</p>`;
        return;
      }
      host.innerHTML = cl.assignedSemiotics
        .map((as, idx) => `
          <div class="card" style="padding:10px;margin-bottom:10px;border-left:4px solid #a855f7;">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <div><span class="pill">${as.area}</span> <strong>${as.name}</strong></div>
              <button type="button" class="btn danger rem-sm-btn" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Remove</button>
            </div>
            <div class="grid-2">
              <label style="font-size:12px;">Encoding Strategy <input class="sm-real" data-i="${idx}" value="${(as.realization || '').replace(/"/g, '"')}" style="width:100%;" /></label>
              <label style="font-size:12px;">Social Context & Examples <input class="sm-notes" data-i="${idx}" value="${(as.notes || '').replace(/"/g, '"')}" style="width:100%;" /></label>
            </div>
          </div>`)
        .join('');
      host.querySelectorAll('.sm-real').forEach((el) => (el.oninput = () => { cl.assignedSemiotics[Number(el.dataset.i)].realization = el.value; StudioStore.commit(); }));
      host.querySelectorAll('.sm-notes').forEach((el) => (el.oninput = () => { cl.assignedSemiotics[Number(el.dataset.i)].notes = el.value; StudioStore.commit(); }));
      host.querySelectorAll('.rem-sm-btn').forEach((btn) => { btn.onclick = () => { cl.assignedSemiotics.splice(Number(btn.dataset.i), 1); StudioStore.saveNow(); drawCatalog(); drawAssigned(); }; });
    }

    body.querySelector('#sm-area-sel').onchange = (e) => { areaFilter = e.target.value; drawCatalog(); };
    body.querySelector('#sm-search').oninput = (e) => { searchFilter = e.target.value.toLowerCase(); drawCatalog(); };
    drawCatalog();
    drawAssigned();
  }

  function renderLexiconTab(body, cl) {
    body.innerHTML = `
      <div class="card">
        <div class="row" style="margin-bottom:10px;">
          <input id="lx-form" placeholder="Orthographic / Phonemic Form *" />
          <input id="lx-ipa" placeholder="/IPA/" />
          <input id="lx-pos" placeholder="POS / Noun Class" />
          <input id="lx-gloss" placeholder="Gloss / Definition *" style="flex:1;" />
          <button type="button" class="btn" id="lx-add">+ Add Entry</button>
        </div>
        <table>
          <thead><tr><th>Form</th><th>IPA</th><th>POS / Class</th><th>Gloss</th><th>Action</th></tr></thead>
          <tbody>
            ${cl.lexicon.map((w, idx) => `<tr><td><strong>${w.form}</strong></td><td class="mono">${w.ipa || ''}</td><td>${w.pos || ''}</td><td>${w.gloss}</td><td><button type="button" class="btn danger lx-del" data-i="${idx}">Delete</button></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    body.querySelector('#lx-add').onclick = () => {
      const form = body.querySelector('#lx-form').value.trim();
      const gloss = body.querySelector('#lx-gloss').value.trim();
      if (!form || !gloss) return;
      cl.lexicon.unshift({ form, ipa: body.querySelector('#lx-ipa').value.trim(), pos: body.querySelector('#lx-pos').value.trim(), gloss });
      StudioStore.saveNow();
      renderLexiconTab(body, cl);
    };
    body.querySelectorAll('.lx-del').forEach((b) => (b.onclick = () => { cl.lexicon.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); renderLexiconTab(body, cl); }));
  }

  // ==================== FORMAL OPENTYPE (.OTF) FONT CREATOR WITH AUTO-ROTATING PENMANSHIP GUIDES ====================
  function renderGlyphScannerTab(body, cl) {
    ensureConlangArrays(cl);
    const cfg = cl.scriptConfig;

    let brushTool = 'pen';
    let brushSize = 8;
    let strokes = [];
    let activeStroke = null;
    let editingGlyphIdx = null;
    let bgImageObj = null;

    const cachedFont = compiledFontCache.get(cl.id);

    body.innerHTML = `
      <!-- Top Formal Font Style, Direction & Compiler Bar -->
      <div class="card" style="border-left:4px solid #38bdf8;">
        <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:6px;">
          <div class="row">
            <label style="font-size:12px;"><strong>Typographic Font Style:</strong>
              <select id="sc-style" style="font-weight:700;">
                <option value="times" ${cfg.fontStyle === 'times' ? 'selected' : ''}>🏛️ Times New Roman (Classical High-Contrast Serif)</option>
                <option value="naveid" ${cfg.fontStyle === 'naveid' ? 'selected' : ''}>✒️ Naveid Arabic (Modern Geometric 35° Qalam)</option>
                <option value="tinta" ${cfg.fontStyle === 'tinta' ? 'selected' : ''}>🖌️ Tinta Arabic (Expressive Tapered Ink Calligraphy)</option>
                <option value="raw" ${cfg.fontStyle === 'raw' ? 'selected' : ''}>✏️ Raw Hand-Drawn / Exact Scan</option>
              </select>
            </label>
            <label style="font-size:12px;"><strong>Script Direction:</strong>
              <select id="sc-dir" style="font-weight:700;">
                <option value="horizontal-ltr" ${cfg.direction === 'horizontal-ltr' ? 'selected' : ''}>➡⬇ Horizontal Left-to-Right (Latin / Serif)</option>
                <option value="horizontal-rtl" ${cfg.direction === 'horizontal-rtl' ? 'selected' : ''}>⬅⬇ Horizontal Right-to-Left (Arabic / Hebrew)</option>
                <option value="vertical-lr" ${cfg.direction === 'vertical-lr' ? 'selected' : ''}>⬇➡ Top-to-Bottom, Left-to-Right (Mongolian)</option>
                <option value="vertical-rl" ${cfg.direction === 'vertical-rl' ? 'selected' : ''}>⬇⬅ Top-to-Bottom, Right-to-Left (CJK)</option>
              </select>
            </label>
            <label style="font-size:12px;">Size:
              <input id="sc-gsize" type="number" min="20" max="96" value="${cfg.glyphSize || 56}" style="width:58px;" /> px
            </label>
          </div>
          <div class="row">
            <button type="button" class="btn" id="sc-build-font">⚡ Transform & Compile Font (.otf)</button>
            <button type="button" class="btn secondary" id="sc-download-otf" ${cachedFont ? '' : 'disabled'}>💾 Download .otf Font</button>
          </div>
        </div>
        <div class="row" style="justify-content:space-between;">
          <div id="sc-font-status" style="font-size:11.5px;color:var(--muted);">
            ${
              cachedFont
                ? `✅ Active typable OpenType font loaded in "${cfg.fontStyle}" style (${cachedFont.glyphCount} letters).`
                : 'Draw letters using the Top, Midline, and Bottom penmanship guides—they automatically standardize into your chosen font style.'
            }
          </div>
          <label style="font-size:11.5px;cursor:pointer;">
            <input type="checkbox" id="sc-std-chk" ${cfg.autoStandardize !== false ? 'checked' : ''} /> Auto-Standardize Stems & Snap to Guides
          </label>
        </div>
      </div>

      <div class="grid-2" style="align-items:start;">
        <!-- Left: Visual Glyph Creator with Auto-Rotating Penmanship Lines -->
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">✍️ Draw or Scan Letter Glyph</h3>
            <span id="gc-edit-badge" class="pill" style="display:none;">Editing Letter</span>
          </div>

          <div class="row" style="margin-bottom:8px;gap:6px;">
            <button type="button" class="btn" id="gc-tool-pen">✒️ Styled Pen</button>
            <button type="button" class="btn ghost" id="gc-tool-ers">🧹 Eraser</button>
            <label style="font-size:11.5px;">Weight:
              <input id="gc-size" type="range" min="4" max="16" value="${brushSize}" style="width:70px;vertical-align:middle;" />
            </label>
            <select id="gc-guide" style="font-size:11.5px;padding:4px 6px;">
              <option value="auto-penmanship" ${cfg.guideMode === 'auto-penmanship' ? 'selected' : ''}>Guides: Penmanship (Auto-Rotates)</option>
              <option value="grid" ${cfg.guideMode === 'grid' ? 'selected' : ''}>Guides: 4×4 Grid</option>
              <option value="none" ${cfg.guideMode === 'none' ? 'selected' : ''}>No Guides</option>
            </select>
          </div>

          <div style="display:flex;justify-content:center;padding:8px;background:var(--th-bg);border:1px solid var(--card-border);border-radius:6px;margin-bottom:10px;">
            <canvas id="gc-canvas" width="260" height="260" style="background:#ffffff;border:2px solid #64748b;border-radius:4px;cursor:crosshair;touch-action:none;"></canvas>
          </div>

          <div class="row" style="justify-content:space-between;margin-bottom:10px;">
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ghost" id="gc-undo">↩ Undo</button>
              <button type="button" class="btn secondary" id="gc-clear">Clear</button>
            </div>
            <label class="btn ghost" style="cursor:pointer;font-size:11.5px;padding:5px 9px;">
              📷 Scan / Upload Picture <input type="file" id="gl-file" accept="image/*" style="display:none;" />
            </label>
          </div>

          <div class="row" style="padding-top:8px;border-top:1px solid var(--td-border);">
            <input id="gl-char" maxlength="2" placeholder="Keyboard Letter (e.g., a, A, k) *" style="flex:1;font-weight:700;" />
            <button type="button" class="btn" id="gc-save-glyph">💾 Save Letter & Update Font</button>
          </div>
        </div>

        <!-- Right: Full-Width Real Typable Font Playground -->
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">⌨️ Live Typable Font Playground</h3>
            <span class="pill" id="sc-dir-pill">${cfg.fontStyle.toUpperCase()} • ${cfg.direction}</span>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px;">
            Click inside the parchment area below and <strong>type directly on your keyboard</strong>. Lowercase letters drawn between the dashed midline and baseline align automatically with tall uppercase letters.
          </div>

          <div id="sc-typable-editor" contenteditable="true" spellcheck="false"
            style="width:100%;min-height:310px;max-height:420px;overflow:auto;padding:18px;background:#fffdf7;color:#0f172a;border:2px solid #94a3b8;border-radius:6px;outline:none;line-height:1.25;">${(cfg.sampleText || '').replace(/</g, '<')}</div>
        </div>
      </div>

      <!-- Saved Font Character Map -->
      <div class="card">
        <h3 style="margin-top:0;">Font Character Map (${cl.glyphs.length} Letters)</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(110px, 1fr));gap:10px;">
          ${
            cl.glyphs.length
              ? cl.glyphs
                  .map(
                    (g, idx) => `
                <div class="card" style="text-align:center;padding:8px;margin-bottom:0;">
                  <img src="${g.dataUrl}" style="width:60px;height:60px;object-fit:contain;border:1px solid var(--card-border);background:#ffffff;padding:3px;border-radius:4px;" />
                  <div class="mono" style="margin-top:4px;font-weight:700;font-size:13px;">Key: "${g.translit}"</div>
                  <div class="row" style="justify-content:center;gap:4px;margin-top:5px;">
                    <button type="button" class="btn ghost gl-edit" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">Edit</button>
                    <button type="button" class="btn danger gl-del" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">Del</button>
                  </div>
                </div>`
                  )
                  .join('')
              : '<p style="color:var(--muted);grid-column:1 / -1;">Draw or scan a glyph above, assign a keyboard letter (e.g., <code>a</code>), and click <strong>Save Letter & Update Font</strong>.</p>'
          }
        </div>
      </div>
    `;

    const canvas = body.querySelector('#gc-canvas');
    const ctx = canvas.getContext('2d');
    const typableEl = body.querySelector('#sc-typable-editor');
    const dirPillEl = body.querySelector('#sc-dir-pill');
    const statusEl = body.querySelector('#sc-font-status');
    const downloadBtn = body.querySelector('#sc-download-otf');

    function applyTypableEditorStyle() {
      const activeFont = compiledFontCache.get(cl.id);
      const dir = cfg.direction || 'horizontal-ltr';
      const gSize = Number(cfg.glyphSize) || 56;

      if (dirPillEl) {
        dirPillEl.textContent = `${(cfg.fontStyle || 'times').toUpperCase()} • ${dir}`;
      }

      typableEl.style.fontSize = `${gSize}px`;
      typableEl.style.fontFamily = activeFont ? `"${activeFont.fontFamily}", Georgia, serif` : 'Georgia, serif';

      if (dir === 'vertical-lr') {
        typableEl.style.writingMode = 'vertical-lr';
        typableEl.style.textOrientation = 'upright';
        typableEl.style.direction = 'ltr';
        typableEl.style.textAlign = 'left';
      } else if (dir === 'vertical-rl') {
        typableEl.style.writingMode = 'vertical-rl';
        typableEl.style.textOrientation = 'upright';
        typableEl.style.direction = 'ltr';
        typableEl.style.textAlign = 'left';
      } else if (dir === 'horizontal-rtl') {
        typableEl.style.writingMode = 'horizontal-tb';
        typableEl.style.textOrientation = 'mixed';
        typableEl.style.direction = 'rtl';
        typableEl.style.textAlign = 'right';
      } else {
        typableEl.style.writingMode = 'horizontal-tb';
        typableEl.style.textOrientation = 'mixed';
        typableEl.style.direction = 'ltr';
        typableEl.style.textAlign = 'left';
      }

      typableEl.style.display = 'none';
      void typableEl.offsetHeight;
      typableEl.style.display = 'block';
    }

    async function rebuildFontNow(rerenderGrid = false) {
      if (!cl.glyphs.length) {
        statusEl.textContent = 'Add at least one drawn or scanned letter to compile a typable .otf font.';
        return;
      }
      statusEl.textContent = `Standardizing glyphs into "${cfg.fontStyle}" style & compiling OpenType (.otf) font...`;
      try {
        const res = await compileAndLoadConlangFont(cl);
        StudioStore.commit();
        downloadBtn.disabled = false;
        statusEl.textContent = `✅ Compiled & loaded typable OpenType font in "${cfg.fontStyle}" style (${res.glyphCount} letters).`;
        applyTypableEditorStyle();
        if (rerenderGrid) renderGlyphScannerTab(body, cl);
      } catch (err) {
        statusEl.textContent = `Font compilation error: ${err.message}`;
      }
    }

    function redrawCanvas(includeGuides = true) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (includeGuides) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (bgImageObj) ctx.drawImage(bgImageObj, 0, 0, canvas.width, canvas.height);

      if (includeGuides) {
        ctx.save();
        const vertical = isVerticalDir(cfg.direction);

        if (cfg.guideMode === 'auto-penmanship') {
          ctx.font = '10px Tahoma, sans-serif';
          if (vertical) {
            // ROTATED 90° VERTICAL PENMANSHIP GUIDES (Left Bound, Dashed Spine, Right Bound + Top/Bottom Joins)
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(METRICS.leftX, 0); ctx.lineTo(METRICS.leftX, canvas.height);
            ctx.moveTo(METRICS.rightX, 0); ctx.lineTo(METRICS.rightX, canvas.height);
            ctx.stroke();

            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ctx.moveTo(METRICS.spineX, 0); ctx.lineTo(METRICS.spineX, canvas.height);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(220, 38, 38, 0.35)';
            ctx.setLineDash([3, 4]);
            ctx.beginPath();
            ctx.moveTo(0, METRICS.vTopY); ctx.lineTo(canvas.width, METRICS.vTopY);
            ctx.moveTo(0, METRICS.vBotY); ctx.lineTo(canvas.width, METRICS.vBotY);
            ctx.stroke();

            ctx.fillStyle = '#64748b';
            ctx.fillText('LEFT', METRICS.leftX - 30, 14);
            ctx.fillStyle = '#0284c7';
            ctx.fillText('SPINE', METRICS.spineX - 15, 14);
            ctx.fillStyle = '#64748b';
            ctx.fillText('RIGHT', METRICS.rightX + 4, 14);
          } else {
            // HORIZONTAL PENMANSHIP GUIDES (Solid Top, Dashed Midline, Solid Baseline, Faint Descender)
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.3;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(0, METRICS.topY); ctx.lineTo(canvas.width, METRICS.topY);
            ctx.moveTo(0, METRICS.baseY); ctx.lineTo(canvas.width, METRICS.baseY);
            ctx.stroke();

            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ctx.moveTo(0, METRICS.midY); ctx.lineTo(canvas.width, METRICS.midY);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
            ctx.setLineDash([2, 4]);
            ctx.beginPath();
            ctx.moveTo(0, METRICS.descY); ctx.lineTo(canvas.width, METRICS.descY);
            ctx.stroke();

            ctx.fillStyle = '#64748b';
            ctx.fillText('TOP', 6, METRICS.topY - 4);
            ctx.fillStyle = '#0284c7';
            ctx.fillText('MID', 6, METRICS.midY - 4);
            ctx.fillStyle = '#64748b';
            ctx.fillText('BASE', 6, METRICS.baseY - 4);
            ctx.fillStyle = '#94a3b8';
            ctx.fillText('DESC', 6, METRICS.descY - 4);
          }
        } else if (cfg.guideMode === 'grid') {
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.3)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          for (let g = 65; g < canvas.width; g += 65) {
            ctx.beginPath();
            ctx.moveTo(g, 0); ctx.lineTo(g, canvas.height);
            ctx.moveTo(0, g); ctx.lineTo(canvas.width, g);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      for (const st of strokes) {
        drawStyledStroke(ctx, st, cfg.fontStyle || 'times', cfg.direction, cfg.autoStandardize !== false, !includeGuides);
      }
    }

    function getCanvasPos(ev) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) * (canvas.width / rect.width),
        y: (ev.clientY - rect.top) * (canvas.height / rect.height)
      };
    }

    canvas.onpointerdown = (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      activeStroke = { tool: brushTool, size: brushSize, color: '#0f172a', points: [getCanvasPos(ev)] };
      strokes.push(activeStroke);
      redrawCanvas(true);
    };
    canvas.onpointermove = (ev) => {
      if (!activeStroke) return;
      activeStroke.points.push(getCanvasPos(ev));
      redrawCanvas(true);
    };
    canvas.onpointerup = () => { activeStroke = null; };
    canvas.onpointercancel = () => { activeStroke = null; };

    function updateToolButtons() {
      body.querySelector('#gc-tool-pen').className = `btn ${brushTool === 'pen' ? '' : 'ghost'}`;
      body.querySelector('#gc-tool-ers').className = `btn ${brushTool === 'eraser' ? '' : 'ghost'}`;
    }

    body.querySelector('#gc-tool-pen').onclick = () => { brushTool = 'pen'; updateToolButtons(); };
    body.querySelector('#gc-tool-ers').onclick = () => { brushTool = 'eraser'; updateToolButtons(); };
    body.querySelector('#gc-size').oninput = (e) => { brushSize = Number(e.target.value); };
    body.querySelector('#gc-guide').onchange = (e) => { cfg.guideMode = e.target.value; StudioStore.commit(); redrawCanvas(true); };
    body.querySelector('#sc-std-chk').onchange = (e) => {
      cfg.autoStandardize = e.target.checked;
      StudioStore.saveNow();
      redrawCanvas(true);
      rebuildFontNow(true);
    };
    body.querySelector('#gc-undo').onclick = () => { strokes.pop(); redrawCanvas(true); };
    body.querySelector('#gc-clear').onclick = () => {
      strokes = [];
      bgImageObj = null;
      editingGlyphIdx = null;
      body.querySelector('#gc-edit-badge').style.display = 'none';
      redrawCanvas(true);
    };

    body.querySelector('#gl-file').onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => { bgImageObj = img; redrawCanvas(true); };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    };

    body.querySelector('#gc-save-glyph').onclick = async () => {
      const translit = body.querySelector('#gl-char').value.trim();
      if (!translit) { body.querySelector('#gl-char').focus(); return; }
      redrawCanvas(false);
      const cleanDataUrl = canvas.toDataURL('image/png');
      redrawCanvas(true);

      const savedStrokes = strokes.length ? JSON.parse(JSON.stringify(strokes)) : [];
      const glyphRecord = { translit, dataUrl: cleanDataUrl, strokes: savedStrokes };

      if (editingGlyphIdx !== null && cl.glyphs[editingGlyphIdx]) {
        cl.glyphs[editingGlyphIdx] = glyphRecord;
      } else {
        const existingIdx = cl.glyphs.findIndex((g) => g.translit === translit);
        if (existingIdx >= 0) cl.glyphs[existingIdx] = glyphRecord;
        else cl.glyphs.push(glyphRecord);
      }
      StudioStore.saveNow();
      await compileAndLoadConlangFont(cl).catch(() => {});
      renderGlyphScannerTab(body, cl);
    };

    body.querySelector('#sc-style').onchange = (e) => {
      cfg.fontStyle = e.target.value;
      StudioStore.saveNow();
      redrawCanvas(true);
      rebuildFontNow(true);
    };

    body.querySelector('#sc-build-font').onclick = () => rebuildFontNow(true);

    downloadBtn.onclick = () => {
      const entry = compiledFontCache.get(cl.id);
      if (!entry) return;
      const fileName = `${(cl.name || 'ConlangScript').replace(/\W+/g, '_')}_${cfg.fontStyle}.otf`;
      if (window.typologyDesktop?.exportFile) {
        window.typologyDesktop.exportFile({ defaultName: fileName, content: entry.base64, isBase64: true });
      } else {
        const blob = new Blob([entry.buffer], { type: 'font/otf' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fileName;
        a.click();
      }
    };

    body.querySelector('#sc-dir').onchange = (e) => {
      cfg.direction = e.target.value;
      StudioStore.saveNow();
      redrawCanvas(true);
      applyTypableEditorStyle();
      rebuildFontNow(false);
    };
    body.querySelector('#sc-gsize').oninput = (e) => {
      cfg.glyphSize = Number(e.target.value) || 56;
      StudioStore.commit();
      applyTypableEditorStyle();
    };
    typableEl.oninput = () => { cfg.sampleText = typableEl.innerText; StudioStore.commit(); };

    body.querySelectorAll('.gl-edit').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.i);
        const g = cl.glyphs[idx];
        if (!g) return;
        editingGlyphIdx = idx;
        body.querySelector('#gl-char').value = g.translit;
        const badge = body.querySelector('#gc-edit-badge');
        badge.textContent = `Editing "${g.translit}"`;
        badge.style.display = 'inline-block';

        if (Array.isArray(g.strokes) && g.strokes.length) {
          strokes = JSON.parse(JSON.stringify(g.strokes));
          bgImageObj = null;
          redrawCanvas(true);
        } else {
          strokes = [];
          const img = new Image();
          img.onload = () => { bgImageObj = img; redrawCanvas(true); };
          img.src = g.dataUrl;
        }
      };
    });

    body.querySelectorAll('.gl-del').forEach((b) => {
      b.onclick = async () => {
        cl.glyphs.splice(Number(b.dataset.i), 1);
        StudioStore.saveNow();
        if (cl.glyphs.length) await compileAndLoadConlangFont(cl).catch(() => {});
        renderGlyphScannerTab(body, cl);
      };
    });

    redrawCanvas(true);
    applyTypableEditorStyle();
    if (cl.glyphs.length && (!cachedFont || cachedFont.styleKey !== cfg.fontStyle || cachedFont.direction !== cfg.direction)) {
      rebuildFontNow(false);
    }
  }

  return { render };
})();