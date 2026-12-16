// web/app/studio_conlang.js
// Constructed Language Studio: Sketch & Genealogy, Typological Features, Pragmatics/Semiotics,
// Lexicon, Documents, Spreadsheets, AND Guide-Aware + Hollow-Loop OpenType (.otf) Font Creator.
// Keeps circular/bowl strokes hollow (with outer + inner contours) while connecting ends cleanly
// and aligning with textbook guide lines.
window.StudioConlang = (() => {
  let activeConlangId = null;
  let activeTab = 'sketch';
  let activeSpreadsheetId = null;
  let opentypeLoadPromise = null;
  const compiledFontCache = new Map();

  // Handwriting textbook metrics on a 260x260 canvas
  const METRICS = {
    canvasSize: 260,
    topY: 46,
    midY: 118,
    baseY: 190,
    descY: 236,
    leftX: 48,
    spineX: 130,
    rightX: 212,
    vTopY: 28,
    vBotY: 232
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
        fontStyle: 'tengwar', // 'tengwar' | 'times' | 'naveid' | 'tinta' | 'cursive' | 'raw'
        connectable: false,
        guideSnapStrength: 0.75,
        closeCircles: true,
        streamline: 0.55,
        smoothing: 0.55,
        glyphSize: 56,
        glyphGap: 2,
        guideMode: 'textbook',
        autoStandardize: true,
        scanThreshold: 175,
        sampleText: ''
      };
    }
    if (!cl.scriptConfig.fontStyle) cl.scriptConfig.fontStyle = 'tengwar';
    if (!cl.scriptConfig.guideMode) cl.scriptConfig.guideMode = 'textbook';
    if (cl.scriptConfig.connectable === undefined) cl.scriptConfig.connectable = false;
    if (cl.scriptConfig.guideSnapStrength === undefined) cl.scriptConfig.guideSnapStrength = 0.75;
    if (cl.scriptConfig.closeCircles === undefined) cl.scriptConfig.closeCircles = true;
    if (cl.scriptConfig.streamline === undefined) cl.scriptConfig.streamline = 0.55;
    if (cl.scriptConfig.smoothing === undefined) cl.scriptConfig.smoothing = 0.55;
    if (cl.scriptConfig.autoStandardize === undefined) cl.scriptConfig.autoStandardize = true;
    if (cl.scriptConfig.scanThreshold === undefined) cl.scriptConfig.scanThreshold = 175;
  }

  function isVerticalDir(dir) {
    return dir === 'vertical-lr' || dir === 'vertical-rl';
  }

  function clampPt(p) {
    return {
      x: Math.max(4, Math.min(METRICS.canvasSize - 4, p.x)),
      y: Math.max(4, Math.min(METRICS.canvasSize - 4, p.y))
    };
  }

  // ==================== RAW DRAWING RENDERER (WHILE DRAWING) ====================
  function drawRawStroke(ctx, st, forExport = false) {
    if (!st.points || !st.points.length) return;
    ctx.save();
    if (st.tool === 'eraser') {
      ctx.globalCompositeOperation = forExport ? 'destination-out' : 'source-over';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (st.size || 8) * 2;
    } else {
      ctx.strokeStyle = st.color || '#0f172a';
      ctx.lineWidth = st.size || 8;
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(st.points[0].x, st.points[0].y);
    for (let i = 1; i < st.points.length; i++) ctx.lineTo(st.points[i].x, st.points[i].y);
    ctx.stroke();
    ctx.restore();
  }

  // ==================== GEOMETRY, GUIDE SNAPPING & HOLLOW LOOP CLOSURE ====================
  function perpDistToLine(pt, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(pt.x - a.x, pt.y - a.y);
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
  }

  function ramerDouglasPeucker(pts, epsilon = 1.2) {
    if (!pts || pts.length <= 2) return (pts || []).map(clampPt);
    let maxD = 0;
    let idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = perpDistToLine(pts[i], pts[0], pts[pts.length - 1]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > epsilon) {
      const left = ramerDouglasPeucker(pts.slice(0, idx + 1), epsilon);
      const right = ramerDouglasPeucker(pts.slice(idx), epsilon);
      return [...left.slice(0, -1), ...right];
    }
    return [clampPt(pts[0]), clampPt(pts[pts.length - 1])];
  }

  function chaikinSmooth(pts, iterations = 2, keepEnds = true) {
    if (!pts || pts.length < 3) return (pts || []).map(clampPt);
    let cur = pts.map(clampPt);
    for (let iter = 0; iter < iterations; iter++) {
      if (cur.length < 3) break;
      const next = [];
      if (keepEnds) next.push(cur[0]);
      for (let i = 0; i < cur.length - 1; i++) {
        const p0 = cur[i];
        const p1 = cur[i + 1];
        next.push(clampPt({ x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y }));
        next.push(clampPt({ x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y }));
      }
      if (keepEnds) next.push(cur[cur.length - 1]);
      cur = next;
    }
    return cur;
  }

  function streamlinePoints(rawPts, streamlineAmount = 0.55) {
    if (!rawPts || !rawPts.length) return [];
    const pts = rawPts.map(clampPt);
    if (pts.length === 1) return pts;

    const s = Math.max(0, Math.min(0.92, Number(streamlineAmount) ?? 0.55));
    const factor = 0.15 + (1 - s) * 0.7;

    const out = [{ x: pts[0].x, y: pts[0].y }];
    let prev = { x: pts[0].x, y: pts[0].y };

    for (let i = 1; i < pts.length; i++) {
      const cur = pts[i];
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1.2) continue;

      const nextPt = clampPt({
        x: prev.x + dx * factor,
        y: prev.y + dy * factor
      });
      out.push(nextPt);
      prev = nextPt;
    }

    const last = pts[pts.length - 1];
    if (Math.hypot(last.x - prev.x, last.y - prev.y) > 0.8) {
      out.push(last);
    }
    return out;
  }

  function applyGuideApproximation(pts, direction, guideSnapStrength = 0.75, enabled = true) {
    if (!enabled || !pts || pts.length < 2) return (pts || []).map(clampPt);
    const alpha = Math.max(0, Math.min(1, Number(guideSnapStrength) ?? 0.75));
    if (alpha <= 0) return pts.map(clampPt);

    const out = pts.map((p) => ({ x: p.x, y: p.y }));
    const vertical = isVerticalDir(direction);
    const snapTol = 12;

    const snapCoord = (val, guides) => {
      for (const g of guides) {
        if (Math.abs(val - g) <= snapTol) return val + (g - val) * alpha;
      }
      return val;
    };

    if (!vertical) {
      const hGuides = [METRICS.topY, METRICS.midY, METRICS.baseY, METRICS.descY];
      out[0].y = snapCoord(out[0].y, hGuides);
      out[out.length - 1].y = snapCoord(out[out.length - 1].y, hGuides);

      const dx = Math.abs(out[out.length - 1].x - out[0].x);
      const dy = Math.abs(out[out.length - 1].y - out[0].y);
      if (dx > 24 && dy < 16) {
        const avgY = out.reduce((s, p) => s + p.y, 0) / out.length;
        const targetY = snapCoord(avgY, hGuides);
        for (let i = 0; i < out.length; i++) {
          out[i].y = out[i].y + (targetY - out[i].y) * (alpha * 0.75);
        }
      }
    } else {
      const vGuides = [METRICS.leftX, METRICS.spineX, METRICS.rightX];
      out[0].x = snapCoord(out[0].x, vGuides);
      out[out.length - 1].x = snapCoord(out[out.length - 1].x, vGuides);

      const dx = Math.abs(out[out.length - 1].x - out[0].x);
      const dy = Math.abs(out[out.length - 1].y - out[0].y);
      if (dy > 24 && dx < 16) {
        const avgX = out.reduce((s, p) => s + p.x, 0) / out.length;
        const targetX = snapCoord(avgX, vGuides);
        for (let i = 0; i < out.length; i++) {
          out[i].x = out[i].x + (targetX - out[i].x) * (alpha * 0.75);
        }
      }
    }

    return out.map(clampPt);
  }

  function closeCircularOrBowlStroke(pts, enabled = true) {
    if (!enabled || !pts || pts.length < 6) return { points: (pts || []).map(clampPt), closed: false };

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let sumX = 0, sumY = 0;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      sumX += p.x;
      sumY += p.y;
    }

    const w = maxX - minX;
    const h = maxY - minY;
    if (w < 16 || h < 16) return { points: pts.map(clampPt), closed: false };

    const cx = sumX / pts.length;
    const cy = sumY / pts.length;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const endDist = Math.hypot(last.x - first.x, last.y - first.y);
    const maxDim = Math.max(w, h);

    let totalSweep = 0;
    let prevAng = Math.atan2(pts[0].y - cy, pts[0].x - cx);
    for (let i = 1; i < pts.length; i++) {
      const ang = Math.atan2(pts[i].y - cy, pts[i].x - cx);
      let d = ang - prevAng;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      totalSweep += d;
      prevAng = ang;
    }

    if (Math.abs(totalSweep) >= (210 * Math.PI) / 180 && endDist <= maxDim * 0.72) {
      const out = pts.map((p) => ({ x: p.x, y: p.y }));
      const blendSteps = Math.min(6, Math.max(2, Math.floor(out.length / 4)));
      const anchor = { x: out[0].x, y: out[0].y };
      for (let k = 1; k <= blendSteps; k++) {
        const idx = out.length - blendSteps - 1 + k;
        if (idx > 0 && idx < out.length) {
          const t = k / blendSteps;
          out[idx].x = out[idx].x + (anchor.x - out[idx].x) * t;
          out[idx].y = out[idx].y + (anchor.y - out[idx].y) * t;
        }
      }
      out.push({ x: anchor.x, y: anchor.y });
      return { points: out.map(clampPt), closed: true };
    }

    return { points: pts.map(clampPt), closed: false };
  }

  // Returns an array of rings: [outerRing] for open strokes, or [outerRing, innerHoleRing] for closed circular loops
  function buildFreehandRings(rawPts, baseSize, styleKey, cfg) {
    const streamlined = streamlinePoints(rawPts, Number(cfg.streamline ?? 0.55));
    if (!streamlined.length) return [];

    const sz = Math.max(3, Math.min(18, Number(baseSize) || 8));
    if (streamlined.length === 1) {
      const p = streamlined[0];
      const r = sz * 0.65;
      const ring = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ring.push(clampPt({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }));
      }
      return [ring];
    }

    const simplified = ramerDouglasPeucker(streamlined, 1.15);
    const guideAligned = applyGuideApproximation(
      simplified,
      cfg.direction || 'horizontal-ltr',
      Number(cfg.guideSnapStrength ?? 0.75),
      cfg.autoStandardize !== false
    );
    const loopRes = closeCircularOrBowlStroke(guideAligned, cfg.closeCircles !== false);
    const spine =
      loopRes.points.length >= 3
        ? chaikinSmooth(loopRes.points, Math.max(1, Math.round(1 + Number(cfg.smoothing ?? 0.55) * 2)), true)
        : loopRes.points;

    const isClosedLoop =
      loopRes.closed ||
      (spine.length >= 4 && Math.hypot(spine[spine.length - 1].x - spine[0].x, spine[spine.length - 1].y - spine[0].y) < 3);

    const outerPts = [];
    const innerPts = [];

    const nibBiasAngle =
      styleKey === 'tengwar'
        ? (22 * Math.PI) / 180
        : styleKey === 'naveid'
        ? (32 * Math.PI) / 180
        : styleKey === 'tinta'
        ? (50 * Math.PI) / 180
        : 0;

    for (let i = 0; i < spine.length; i++) {
      const prev = spine[i === 0 ? (isClosedLoop ? spine.length - 2 : 0) : i - 1];
      const next = spine[i === spine.length - 1 ? (isClosedLoop ? 1 : spine.length - 1) : i + 1];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const tLen = Math.hypot(tx, ty) || 1;
      const ux = tx / tLen;
      const uy = ty / tLen;

      let nx = -uy;
      let ny = ux;

      const tNorm = spine.length > 1 ? i / (spine.length - 1) : 0.5;
      let radius = sz * 0.5;

      if (styleKey === 'times') {
        const stress = Math.abs(uy);
        radius = sz * (0.24 + 0.36 * stress);
      } else if (styleKey === 'tengwar') {
        const swell = 0.85 + 0.25 * Math.sin(tNorm * Math.PI);
        radius = sz * 0.52 * swell;
        nx = nx * 0.82 + Math.cos(nibBiasAngle) * 0.18;
        ny = ny * 0.82 - Math.sin(nibBiasAngle) * 0.18;
        const nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen;
        ny /= nLen;
      } else if (styleKey === 'naveid') {
        radius = sz * 0.52;
        nx = nx * 0.72 + Math.cos(nibBiasAngle) * 0.28;
        ny = ny * 0.72 - Math.sin(nibBiasAngle) * 0.28;
        const nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen;
        ny /= nLen;
      } else if (styleKey === 'tinta') {
        const taper =
          tNorm < 0.12
            ? 0.45 + (tNorm / 0.12) * 0.55
            : tNorm > 0.88
            ? 0.45 + ((1 - tNorm) / 0.12) * 0.55
            : 1.0 + 0.22 * Math.sin(((tNorm - 0.12) / 0.76) * Math.PI);
        radius = sz * 0.52 * taper;
      } else if (styleKey === 'cursive') {
        radius = sz * 0.46;
      } else {
        radius = sz * 0.5;
      }

      outerPts.push(clampPt({ x: spine[i].x + nx * radius, y: spine[i].y + ny * radius }));
      innerPts.push(clampPt({ x: spine[i].x - nx * radius, y: spine[i].y - ny * radius }));
    }

    // If this is a closed circular/bowl loop, keep the center hollow by returning outer + inner hole rings
    if (isClosedLoop && outerPts.length >= 6 && innerPts.length >= 6) {
      const smoothIter = Math.max(1, Math.round(Number(cfg.smoothing ?? 0.55) * 2));
      const cleanOuter = chaikinSmooth(outerPts, smoothIter, false);
      const cleanInner = chaikinSmooth(innerPts, smoothIter, false).reverse();
      return [cleanOuter, cleanInner];
    }

    // Otherwise build a single closed stroke-width ribbon polygon for an open stroke
    const endSpine = spine[spine.length - 1];
    const endLeft = outerPts[outerPts.length - 1];
    const endRight = innerPts[innerPts.length - 1];
    const endR = Math.hypot(endLeft.x - endSpine.x, endLeft.y - endSpine.y);
    const aStart = Math.atan2(endLeft.y - endSpine.y, endLeft.x - endSpine.x);
    const aEnd = Math.atan2(endRight.y - endSpine.y, endRight.x - endSpine.x);
    let sweep = aEnd - aStart;
    if (sweep <= 0) sweep += Math.PI * 2;
    if (sweep > Math.PI) sweep -= Math.PI * 2;

    const endCap = [];
    for (let k = 1; k < 5; k++) {
      const ang = aStart + (sweep * k) / 5;
      endCap.push(clampPt({ x: endSpine.x + Math.cos(ang) * endR, y: endSpine.y + Math.sin(ang) * endR }));
    }

    const startSpine = spine[0];
    const startRight = innerPts[0];
    const startLeft = outerPts[0];
    const startR = Math.hypot(startRight.x - startSpine.x, startRight.y - startSpine.y);
    const sA0 = Math.atan2(startRight.y - startSpine.y, startRight.x - startSpine.x);
    const sA1 = Math.atan2(startLeft.y - startSpine.y, startLeft.x - startSpine.x);
    let sSweep = sA1 - sA0;
    if (sSweep <= 0) sSweep += Math.PI * 2;
    if (sSweep > Math.PI) sSweep -= Math.PI * 2;

    const startCap = [];
    for (let k = 1; k < 5; k++) {
      const ang = sA0 + (sSweep * k) / 5;
      startCap.push(clampPt({ x: startSpine.x + Math.cos(ang) * startR, y: startSpine.y + Math.sin(ang) * startR }));
    }

    const polygon = [...outerPts, ...endCap, ...innerPts.slice().reverse(), ...startCap];
    return [chaikinSmooth(polygon, Math.max(1, Math.round(Number(cfg.smoothing ?? 0.55) * 2)), false)];
  }

  function traceRingMidpoints(ctx, ring) {
    if (!ring || ring.length < 3) return;
    if (ring.length === 3) {
      ctx.moveTo(ring[0].x, ring[0].y);
      ctx.lineTo(ring[1].x, ring[1].y);
      ctx.lineTo(ring[2].x, ring[2].y);
      ctx.closePath();
      return;
    }
    const m0x = (ring[0].x + ring[1].x) * 0.5;
    const m0y = (ring[0].y + ring[1].y) * 0.5;
    ctx.moveTo(m0x, m0y);
    for (let i = 1; i < ring.length; i++) {
      const cur = ring[i];
      const nxt = ring[(i + 1) % ring.length];
      ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) * 0.5, (cur.y + nxt.y) * 0.5);
    }
    ctx.closePath();
  }

  function drawTranslatedStroke(ctx, st, cfg, forExport = false) {
    if (!st.points || !st.points.length) return;
    if (st.tool === 'eraser') {
      ctx.save();
      ctx.globalCompositeOperation = forExport ? 'destination-out' : 'source-over';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (st.size || 8) * 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(st.points[0].x, st.points[0].y);
      for (let i = 1; i < st.points.length; i++) ctx.lineTo(st.points[i].x, st.points[i].y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const styleKey = cfg.fontStyle || 'tengwar';
    const ptsToUse =
      styleKey === 'cursive'
        ? st.points.map((p) => clampPt({ x: p.x - (p.y - METRICS.baseY) * 0.16, y: p.y }))
        : st.points;

    const rings = buildFreehandRings(ptsToUse, st.size || 8, styleKey, cfg);
    if (!rings.length) return;

    ctx.save();
    ctx.fillStyle = st.color || '#0f172a';
    ctx.beginPath();
    for (const ring of rings) {
      traceRingMidpoints(ctx, ring);
    }
    // Use evenodd fill so inner counter loops stay hollow/transparent
    ctx.fill('evenodd');
    ctx.restore();
  }

  function renderTranslatedGlyphDataUrl(rawStrokes, cfg) {
    const off = document.createElement('canvas');
    off.width = METRICS.canvasSize;
    off.height = METRICS.canvasSize;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, off.width, off.height);
    for (const st of rawStrokes || []) {
      drawTranslatedStroke(octx, st, cfg, true);
    }
    return off.toDataURL('image/png');
  }

  // ==================== OPENTYPE (.OTF) VECTORIZER & COMPILER ====================
  function loadImageAsync(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  function signedArea2D(pts) {
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      area += a.x * b.y - b.x * a.y;
    }
    return area * 0.5;
  }

  async function vectorizeGlyphImageToOpenTypePath(dataUrl, opentypeLib, threshold = 175, direction = 'horizontal-ltr', connectable = false) {
    const img = await loadImageAsync(dataUrl);
    const N = 128;
    const off = document.createElement('canvas');
    off.width = N;
    off.height = N;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, N, N);
    octx.drawImage(img, 0, 0, N, N);
    const data = octx.getImageData(0, 0, N, N).data;

    const grid = Array.from({ length: N }, () => new Uint8Array(N));
    let minX = N, maxX = -1, minY = N, maxY = -1;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const idx = (y * N + x) * 4;
        if (data[idx + 3] < 35) continue;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < threshold) {
          grid[y][x] = 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const path = new opentypeLib.Path();
    if (maxX < minX || maxY < minY) return { path, advanceWidth: 500 };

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
          const nextList = adj.get(`${cur.x2},${cur.x2}`) || [];
          cur = nextList.find((e) => !e.used) || null;
        }
        if (pts.length > 4) {
          pts.pop();
          loops.push(pts);
        }
      }
    }

    const vertical = isVerticalDir(direction);
    const glyphSpanW = Math.max(8, maxX - minX + 1);
    const glyphSpanH = Math.max(8, maxY - minY + 1);
    const scale = Math.min(820 / glyphSpanW, 760 / glyphSpanH);
    const baselineInGrid = (METRICS.baseY / METRICS.canvasSize) * N;
    const xShift = vertical ? (1000 - glyphSpanW * scale) / 2 - minX * scale : 24 - minX * scale;

    for (const rawLoop of loops) {
      const simp = ramerDouglasPeucker(rawLoop, 1.1);
      if (simp.length < 3) continue;
      let smoothPts = chaikinSmooth(simp, 1, false).map((pt) => ({
        x: Math.round(Math.max(10, Math.min(940, xShift + pt.x * scale))),
        y: Math.round(
          Math.max(-220, Math.min(820, vertical ? 760 - (pt.y - minY) * scale : (baselineInGrid - pt.y) * scale))
        )
      }));
      if (smoothPts.length < 3) continue;

      // Ensure outer contours are counter-clockwise (> 0) and inner hole contours are clockwise (< 0) in font coordinates
      const area = signedArea2D(smoothPts);
      const isInnerHole = Math.abs(area) < glyphSpanW * glyphSpanH * scale * scale * 0.35 && area < 0;
      if (isInnerHole && area > 0) smoothPts = smoothPts.reverse();

      const m0x = Math.round((smoothPts[0].x + smoothPts[1].x) * 0.5);
      const m0y = Math.round((smoothPts[0].y + smoothPts[1].y) * 0.5);
      path.moveTo(m0x, m0y);

      for (let i = 1; i < smoothPts.length; i++) {
        const cur = smoothPts[i];
        const nxt = smoothPts[(i + 1) % smoothPts.length];
        const midX = Math.round((cur.x + nxt.x) * 0.5);
        const midY = Math.round((cur.y + nxt.y) * 0.5);
        path.quadraticCurveTo(cur.x, cur.y, midX, midY);
      }
      path.close();
    }

    const advanceWidth = vertical
      ? (connectable ? 860 : 1000)
      : Math.max(240, Math.min(960, Math.round(glyphSpanW * scale + (connectable ? 24 : 95))));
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
    const cfg = cl.scriptConfig || {};
    const threshold = Number(cfg.scanThreshold ?? 175);
    const styleKey = cfg.fontStyle || 'tengwar';
    const dir = cfg.direction || 'horizontal-ltr';
    const connectable = Boolean(cfg.connectable);

    const notdefGlyph = new opentypeLib.Glyph({ name: '.notdef', unicode: 0, advanceWidth: 600, path: new opentypeLib.Path() });
    const spaceGlyph = new opentypeLib.Glyph({ name: 'space', unicode: 32, advanceWidth: 420, path: new opentypeLib.Path() });
    const fontGlyphs = [notdefGlyph, spaceGlyph];
    const usedUnicodes = new Set([0, 32]);

    for (const g of cl.glyphs || []) {
      if (!g.translit) continue;
      const sourceStrokes = Array.isArray(g.rawStrokes) && g.rawStrokes.length ? g.rawStrokes : g.strokes;
      if (Array.isArray(sourceStrokes) && sourceStrokes.length) {
        g.dataUrl = renderTranslatedGlyphDataUrl(sourceStrokes, cfg);
      }
      if (!g.dataUrl) continue;

      const cp = g.translit.codePointAt(0);
      if (!cp || usedUnicodes.has(cp)) continue;
      usedUnicodes.add(cp);

      const { path, advanceWidth } = await vectorizeGlyphImageToOpenTypePath(g.dataUrl, opentypeLib, threshold, dir, connectable);
      fontGlyphs.push(
        new opentypeLib.Glyph({
          name: `uni${cp.toString(16).toUpperCase().padStart(4, '0')}`,
          unicode: cp,
          advanceWidth,
          path
        })
      );
    }

    const safeFamily = `ConlangFont_${cl.id.replace(/[^a-zA-Z0-9]/g, '')}_${styleKey}_${connectable ? 'conn' : 'sep'}_${Date.now()}`;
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
      connectable,
      guideSnapStrength: Number(cfg.guideSnapStrength ?? 0.75),
      closeCircles: cfg.closeCircles !== false,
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

  // ==================== GUIDE-AWARE & HOLLOW-LOOP OPENTYPE (.OTF) CREATOR ====================
  function renderGlyphScannerTab(body, cl) {
    ensureConlangArrays(cl);
    const cfg = cl.scriptConfig;

    let brushTool = 'pen';
    let brushSize = 8;
    let rawStrokes = [];
    let showTranslatedAfterDraw = false;
    let activeStroke = null;
    let editingGlyphIdx = null;
    let bgImageObj = null;

    const cachedFont = compiledFontCache.get(cl.id);

    body.innerHTML = `
      <div class="card" style="border-left:4px solid #38bdf8;">
        <div class="row" style="justify-content:space-between;gap:8px;margin-bottom:6px;">
          <div class="row">
            <label style="font-size:12px;"><strong>Font Style:</strong>
              <select id="sc-style" style="font-weight:700;">
                <option value="tengwar" ${cfg.fontStyle === 'tengwar' ? 'selected' : ''}>✨ Quenya & Sindarin (Tengwar Script)</option>
                <option value="times" ${cfg.fontStyle === 'times' ? 'selected' : ''}>🏛️ Times New Roman (Serif)</option>
                <option value="naveid" ${cfg.fontStyle === 'naveid' ? 'selected' : ''}>✒️ Naveid Arabic (32° Qalam)</option>
                <option value="tinta" ${cfg.fontStyle === 'tinta' ? 'selected' : ''}>🖌️ Tinta Arabic (Tapered Ink)</option>
                <option value="cursive" ${cfg.fontStyle === 'cursive' ? 'selected' : ''}>🖋️ Textbook Cursive (Slanted Script)</option>
                <option value="raw" ${cfg.fontStyle === 'raw' ? 'selected' : ''}>✏️ Raw / Exact Scan</option>
              </select>
            </label>
            <label style="font-size:12px;"><strong>Direction:</strong>
              <select id="sc-dir" style="font-weight:700;">
                <option value="horizontal-ltr" ${cfg.direction === 'horizontal-ltr' ? 'selected' : ''}>➡⬇ Horizontal L→R</option>
                <option value="horizontal-rtl" ${cfg.direction === 'horizontal-rtl' ? 'selected' : ''}>⬅⬇ Horizontal R→L</option>
                <option value="vertical-lr" ${cfg.direction === 'vertical-lr' ? 'selected' : ''}>⬇➡ Vertical Top→Bottom L→R (Mongolian)</option>
                <option value="vertical-rl" ${cfg.direction === 'vertical-rl' ? 'selected' : ''}>⬇⬅ Vertical Top→Bottom R→L (CJK)</option>
              </select>
            </label>
            <label style="font-size:12px;">Size:
              <input id="sc-gsize" type="number" min="20" max="96" value="${cfg.glyphSize || 56}" style="width:56px;" /> px
            </label>
          </div>
          <div class="row">
            <button type="button" class="btn" id="sc-build-font">⚡ Recompile Font (.otf)</button>
            <button type="button" class="btn secondary" id="sc-download-otf" ${cachedFont ? '' : 'disabled'}>💾 Download .otf Font</button>
          </div>
        </div>
        <div class="row" style="justify-content:space-between;gap:12px;">
          <div id="sc-font-status" style="font-size:11.5px;color:var(--muted);">
            ${
              cachedFont
                ? `✅ Typable font ready (${cachedFont.styleKey}, ${cachedFont.glyphCount} letters).`
                : 'Uses textbook guide lines for alignment and keeps circular/bowl loops hollow while connecting ends.'
            }
          </div>
          <div class="row" style="gap:10px;">
            <label style="font-size:11.5px;">Guide Align:
              <input id="sc-guide-range" type="range" min="0" max="100" value="${Math.round((cfg.guideSnapStrength ?? 0.75) * 100)}" style="width:58px;vertical-align:middle;" />
            </label>
            <label style="font-size:11.5px;cursor:pointer;">
              <input type="checkbox" id="sc-close-chk" ${cfg.closeCircles !== false ? 'checked' : ''} /> Connect Circles (Hollow)
            </label>
            <label style="font-size:11.5px;cursor:pointer;">
              <input type="checkbox" id="sc-conn-chk" ${cfg.connectable ? 'checked' : ''} /> Tight Spacing
            </label>
          </div>
        </div>
      </div>

      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">✍️ Draw or Scan Letter Glyph</h3>
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ghost" id="gc-toggle-view" style="padding:2px 8px;font-size:11px;">
                ${showTranslatedAfterDraw ? '✨ Font Outline' : '✏️ Raw Stroke'}
              </button>
              <span id="gc-edit-badge" class="pill" style="display:none;">Editing Letter</span>
            </div>
          </div>

          <div class="row" style="margin-bottom:8px;gap:6px;">
            <button type="button" class="btn" id="gc-tool-pen">✒️ Raw Pen</button>
            <button type="button" class="btn ghost" id="gc-tool-ers">🧹 Eraser</button>
            <label style="font-size:11.5px;">Weight:
              <input id="gc-size" type="range" min="4" max="16" value="${brushSize}" style="width:72px;vertical-align:middle;" />
            </label>
            <select id="gc-guide" style="font-size:11.5px;padding:4px 6px;">
              <option value="textbook" ${cfg.guideMode === 'textbook' ? 'selected' : ''}>Textbook Lines (Auto-Rotate)</option>
              <option value="grid" ${cfg.guideMode === 'grid' ? 'selected' : ''}>4×4 Grid</option>
              <option value="none" ${cfg.guideMode === 'none' ? 'selected' : ''}>No Lines</option>
            </select>
          </div>

          <div style="display:flex;justify-content:center;padding:8px;background:var(--th-bg);border:1px solid var(--card-border);border-radius:6px;margin-bottom:10px;">
            <canvas id="gc-canvas" width="260" height="260" style="background:#ffffff;border:2px solid #475569;border-radius:4px;cursor:crosshair;touch-action:none;"></canvas>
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
            <input id="gl-char" maxlength="2" placeholder="Keyboard Letter (e.g., a, b, d) *" style="flex:1;font-weight:700;" />
            <button type="button" class="btn" id="gc-save-glyph">💾 Save & Translate to Font</button>
          </div>
        </div>

        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <h3 style="margin:0;">⌨️ Live Typable Font Playground</h3>
            <span class="pill" id="sc-dir-pill">${cfg.fontStyle.toUpperCase()} • ${cfg.direction}</span>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px;">
            Click inside the parchment area below and <strong>type directly on your keyboard</strong>.
          </div>

          <div id="sc-typable-editor" contenteditable="true" spellcheck="false"
            style="width:100%;min-height:310px;max-height:420px;overflow:auto;padding:18px;background:#fffdf7;color:#0f172a;border:2px solid #94a3b8;border-radius:6px;outline:none;line-height:1.25;">${(cfg.sampleText || '').replace(/</g, '<')}</div>
        </div>
      </div>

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
              : '<p style="color:var(--muted);grid-column:1 / -1;">Draw or scan a glyph above, assign a keyboard letter (e.g., <code>d</code>), and click <strong>Save & Translate to Font</strong>.</p>'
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
        dirPillEl.textContent = `${(cfg.fontStyle || 'tengwar').toUpperCase()} • ${dir}`;
      }

      typableEl.style.fontSize = `${gSize}px`;
      typableEl.style.fontFamily = activeFont ? `"${activeFont.fontFamily}", Georgia, serif` : 'Georgia, serif';
      typableEl.style.letterSpacing = cfg.connectable ? '-0.03em' : '0.02em';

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
      statusEl.textContent = `Translating glyphs into ${cfg.fontStyle} OpenType font...`;
      try {
        const res = await compileAndLoadConlangFont(cl);
        StudioStore.commit();
        downloadBtn.disabled = false;
        statusEl.textContent = `✅ Typable font ready (${res.styleKey}, ${res.glyphCount} letters).`;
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

        if (cfg.guideMode === 'textbook') {
          ctx.font = 'bold 10px Tahoma, sans-serif';
          if (vertical) {
            ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(METRICS.leftX, 0); ctx.lineTo(METRICS.leftX, canvas.height);
            ctx.moveTo(METRICS.rightX, 0); ctx.lineTo(METRICS.rightX, canvas.height);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(2, 132, 199, 0.75)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(METRICS.spineX, 0); ctx.lineTo(METRICS.spineX, canvas.height);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(0, METRICS.vTopY); ctx.lineTo(canvas.width, METRICS.vTopY);
            ctx.moveTo(0, METRICS.vBotY); ctx.lineTo(canvas.width, METRICS.vBotY);
            ctx.stroke();

            ctx.fillStyle = '#1e293b';
            ctx.fillText('TOP', METRICS.leftX - 24, 13);
            ctx.fillStyle = '#0369a1';
            ctx.fillText('MID', METRICS.spineX - 9, 13);
            ctx.fillStyle = '#1e293b';
            ctx.fillText('BOT', METRICS.rightX + 4, 13);
          } else {
            ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(0, METRICS.topY); ctx.lineTo(canvas.width, METRICS.topY);
            ctx.moveTo(0, METRICS.baseY); ctx.lineTo(canvas.width, METRICS.baseY);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(2, 132, 199, 0.75)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(0, METRICS.midY); ctx.lineTo(canvas.width, METRICS.midY);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(0, METRICS.descY); ctx.lineTo(canvas.width, METRICS.descY);
            ctx.stroke();

            ctx.fillStyle = '#1e293b';
            ctx.fillText('TOP', 6, METRICS.topY - 4);
            ctx.fillStyle = '#0369a1';
            ctx.fillText('MID', 6, METRICS.midY - 4);
            ctx.fillStyle = '#1e293b';
            ctx.fillText('BASE', 6, METRICS.baseY - 4);
            ctx.fillStyle = '#475569';
            ctx.fillText('DESC', 6, METRICS.descY - 4);
          }
        } else if (cfg.guideMode === 'grid') {
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
          ctx.lineWidth = 1.1;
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

      const useTranslated = showTranslatedAfterDraw && !activeStroke && rawStrokes.length > 0;
      for (const st of rawStrokes) {
        if (useTranslated) {
          drawTranslatedStroke(ctx, st, cfg, !includeGuides);
        } else {
          drawRawStroke(ctx, st, !includeGuides);
        }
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
      showTranslatedAfterDraw = false;
      const tBtn = body.querySelector('#gc-toggle-view');
      if (tBtn) tBtn.textContent = '✏️ Raw Stroke';
      activeStroke = { tool: brushTool, size: brushSize, color: '#0f172a', points: [getCanvasPos(ev)] };
      rawStrokes.push(activeStroke);
      redrawCanvas(true);
    };
    canvas.onpointermove = (ev) => {
      if (!activeStroke) return;
      activeStroke.points.push(getCanvasPos(ev));
      redrawCanvas(true);
    };
    canvas.onpointerup = () => {
      if (!activeStroke) return;
      activeStroke = null;
      showTranslatedAfterDraw = true;
      const tBtn = body.querySelector('#gc-toggle-view');
      if (tBtn) tBtn.textContent = '✨ Font Outline';
      redrawCanvas(true);
    };
    canvas.onpointercancel = () => {
      activeStroke = null;
      redrawCanvas(true);
    };

    function updateToolButtons() {
      body.querySelector('#gc-tool-pen').className = `btn ${brushTool === 'pen' ? '' : 'ghost'}`;
      body.querySelector('#gc-tool-ers').className = `btn ${brushTool === 'eraser' ? '' : 'ghost'}`;
    }

    body.querySelector('#gc-toggle-view').onclick = () => {
      showTranslatedAfterDraw = !showTranslatedAfterDraw;
      body.querySelector('#gc-toggle-view').textContent = showTranslatedAfterDraw
        ? '✨ Font Outline'
        : '✏️ Raw Stroke';
      redrawCanvas(true);
    };

    body.querySelector('#gc-tool-pen').onclick = () => { brushTool = 'pen'; updateToolButtons(); };
    body.querySelector('#gc-tool-ers').onclick = () => { brushTool = 'eraser'; updateToolButtons(); };
    body.querySelector('#gc-size').oninput = (e) => { brushSize = Number(e.target.value); };
    body.querySelector('#gc-guide').onchange = (e) => { cfg.guideMode = e.target.value; StudioStore.commit(); redrawCanvas(true); };

    body.querySelector('#sc-guide-range').oninput = (e) => {
      cfg.guideSnapStrength = Number(e.target.value) / 100;
      StudioStore.commit();
      redrawCanvas(true);
    };
    body.querySelector('#sc-guide-range').onchange = () => {
      StudioStore.saveNow();
      rebuildFontNow(true);
    };

    body.querySelector('#sc-close-chk').onchange = (e) => {
      cfg.closeCircles = e.target.checked;
      StudioStore.saveNow();
      redrawCanvas(true);
      rebuildFontNow(true);
    };

    body.querySelector('#sc-conn-chk').onchange = (e) => {
      cfg.connectable = e.target.checked;
      StudioStore.saveNow();
      redrawCanvas(true);
      rebuildFontNow(true);
    };

    body.querySelector('#gc-undo').onclick = () => {
      rawStrokes.pop();
      redrawCanvas(true);
    };

    body.querySelector('#gc-clear').onclick = () => {
      rawStrokes = [];
      showTranslatedAfterDraw = false;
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

      const savedRaw = rawStrokes.length ? JSON.parse(JSON.stringify(rawStrokes)) : [];
      const cleanDataUrl = savedRaw.length
        ? renderTranslatedGlyphDataUrl(savedRaw, cfg)
        : (() => {
            redrawCanvas(false);
            const url = canvas.toDataURL('image/png');
            redrawCanvas(true);
            return url;
          })();

      const glyphRecord = { translit, dataUrl: cleanDataUrl, rawStrokes: savedRaw, strokes: savedRaw };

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

        const src = Array.isArray(g.rawStrokes) && g.rawStrokes.length ? g.rawStrokes : g.strokes;
        if (Array.isArray(src) && src.length) {
          rawStrokes = JSON.parse(JSON.stringify(src));
          showTranslatedAfterDraw = true;
          bgImageObj = null;
          redrawCanvas(true);
        } else {
          rawStrokes = [];
          showTranslatedAfterDraw = false;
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
    if (
      cl.glyphs.length &&
      (!cachedFont ||
        cachedFont.styleKey !== cfg.fontStyle ||
        cachedFont.direction !== cfg.direction ||
        cachedFont.connectable !== Boolean(cfg.connectable) ||
        cachedFont.guideSnapStrength !== Number(cfg.guideSnapStrength ?? 0.75) ||
        cachedFont.closeCircles !== (cfg.closeCircles !== false))
    ) {
      rebuildFontNow(false);
    }
  }

  return { render };
})();