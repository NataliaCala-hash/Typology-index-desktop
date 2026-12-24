// web/app/font_forge_geometry.js
// Direction-aware 1000-UPM vector geometry engine.
// Aligns spines, through-lines, and positional variants strictly with the active writing direction.

window.FontForgeGeometry = (() => {
  const DEFAULT_UPM = 1000;
  const DEFAULT_ASCENDER = 800;
  const DEFAULT_DESCENDER = -200;
  const DEFAULT_X_HEIGHT = 500;
  const DEFAULT_CAP_HEIGHT = 700;
  const VALID_POSITIONS = ['init', 'medi', 'fina', 'isol'];

  function cloneContours(contours) {
    return JSON.parse(JSON.stringify(Array.isArray(contours) ? contours : []));
  }

  function createPoint(x, y, type = 'corner', handleIn = null, handleOut = null) {
    return {
      x: Math.round(Number(x) || 0),
      y: Math.round(Number(y) || 0),
      type: ['corner', 'smooth', 'tangent'].includes(type) ? type : 'corner',
      handleIn: handleIn
        ? { dx: Math.round(Number(handleIn.dx) || 0), dy: Math.round(Number(handleIn.dy) || 0) }
        : { dx: 0, dy: 0 },
      handleOut: handleOut
        ? { dx: Math.round(Number(handleOut.dx) || 0), dy: Math.round(Number(handleOut.dy) || 0) }
        : { dx: 0, dy: 0 }
    };
  }

  function createContour(points = [], closed = true, meta = null) {
    const c = {
      closed: closed !== false,
      points: (points || []).map((p) => createPoint(p.x, p.y, p.type, p.handleIn, p.handleOut))
    };
    if (meta && typeof meta === 'object') c.meta = meta;
    return c;
  }

  function enforceNodeConstraints(contour, ptIndex, movedHandle = 'out') {
    const pts = contour?.points;
    if (!pts || !pts[ptIndex]) return;
    const pt = pts[ptIndex];
    if (pt.type === 'corner') return;

    if (pt.type === 'smooth') {
      const src = movedHandle === 'in' ? pt.handleIn : pt.handleOut;
      const dst = movedHandle === 'in' ? pt.handleOut : pt.handleIn;
      const srcLen = Math.hypot(src.dx, src.dy);
      const dstLen = Math.hypot(dst.dx, dst.dy);
      if (srcLen > 0.5 && dstLen > 0.5) {
        dst.dx = Math.round((-src.dx / srcLen) * dstLen);
        dst.dy = Math.round((-src.dy / srcLen) * dstLen);
      }
    } else if (pt.type === 'tangent' && pts.length >= 2) {
      const prev = pts[(ptIndex - 1 + pts.length) % pts.length];
      const next = pts[(ptIndex + 1) % pts.length];
      if (movedHandle === 'out') {
        const vx = pt.x - prev.x, vy = pt.y - prev.y;
        const vLen = Math.hypot(vx, vy), hLen = Math.hypot(pt.handleOut.dx, pt.handleOut.dy);
        if (vLen > 0.5 && hLen > 0.5) {
          pt.handleOut.dx = Math.round((vx / vLen) * hLen);
          pt.handleOut.dy = Math.round((vy / vLen) * hLen);
        }
      } else {
        const vx = pt.x - next.x, vy = pt.y - next.y;
        const vLen = Math.hypot(vx, vy), hLen = Math.hypot(pt.handleIn.dx, pt.handleIn.dy);
        if (vLen > 0.5 && hLen > 0.5) {
          pt.handleIn.dx = Math.round((vx / vLen) * hLen);
          pt.handleIn.dy = Math.round((vy / vLen) * hLen);
        }
      }
    }
  }

  function evalCubic(p0, p1, p2, p3, t) {
    const mt = 1 - t, mt2 = mt * mt, t2 = t * t;
    return {
      x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
      y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y
    };
  }

  function subdivideCubic(p0, p1, p2, p3, t = 0.5) {
    const lerp = (a, b) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const q0 = lerp(p0, p1), q1 = lerp(p1, p2), q2 = lerp(p2, p3);
    const r0 = lerp(q0, q1), r1 = lerp(q1, q2);
    const mid = lerp(r0, r1);
    return { left: [p0, q0, r0, mid], right: [mid, r1, q2, p3] };
  }

  function cubicExtremaParams1D(v0, v1, v2, v3) {
    const a = -v0 + 3 * v1 - 3 * v2 + v3;
    const b = 2 * (v0 - 2 * v1 + v2);
    const c = -v0 + v1;
    const roots = [];
    if (Math.abs(a) < 1e-7) {
      if (Math.abs(b) > 1e-7) {
        const t = -c / b;
        if (t > 0.02 && t < 0.98) roots.push(t);
      }
      return roots;
    }
    const disc = b * b - 4 * a * c;
    if (disc < 0) return roots;
    const sq = Math.sqrt(disc);
    for (const t of [(-b + sq) / (2 * a), (-b - sq) / (2 * a)]) {
      if (t > 0.02 && t < 0.98) roots.push(t);
    }
    return roots.sort((x, y) => x - y);
  }

  function perpDistance(pt, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(pt.x - a.x, pt.y - a.y);
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
  }

  function ramerDouglasPeucker(pts, epsilon = 14) {
    if (!Array.isArray(pts) || pts.length <= 2) return (pts || []).slice();
    let maxDist = 0, index = 0;
    const first = pts[0], last = pts[pts.length - 1];
    for (let i = 1; i < pts.length - 1; i++) {
      const d = perpDistance(pts[i], first, last);
      if (d > maxDist) { maxDist = d; index = i; }
    }
    if (maxDist > epsilon) {
      const left = ramerDouglasPeucker(pts.slice(0, index + 1), epsilon);
      const right = ramerDouglasPeucker(pts.slice(index), epsilon);
      return [...left.slice(0, -1), ...right];
    }
    return [first, last];
  }

  function addExtremaToContours(contours) {
    return cloneContours(contours).map((contour) => {
      const pts = contour.points || [];
      if (pts.length < 2) return contour;
      const segCount = contour.closed ? pts.length : pts.length - 1;
      const newPts = [];
      for (let i = 0; i < segCount; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const p0 = { x: a.x, y: a.y };
        const p1 = { x: a.x + (a.handleOut?.dx || 0), y: a.y + (a.handleOut?.dy || 0) };
        const p2 = { x: b.x + (b.handleIn?.dx || 0), y: b.y + (b.handleIn?.dy || 0) };
        const p3 = { x: b.x, y: b.y };
        const ts = [...cubicExtremaParams1D(p0.x, p1.x, p2.x, p3.x), ...cubicExtremaParams1D(p0.y, p1.y, p2.y, p3.y)].sort((u, v) => u - v);
        const uniqueTs = [];
        for (const t of ts) {
          if (!uniqueTs.length || Math.abs(t - uniqueTs[uniqueTs.length - 1]) > 0.04) uniqueTs.push(t);
        }
        if (!uniqueTs.length) { newPts.push(a); continue; }
        let curSeg = [p0, p1, p2, p3], prevT = 0, curStartHandleIn = a.handleIn, curStartType = a.type;
        for (const t of uniqueTs) {
          const localT = (t - prevT) / (1 - prevT);
          const { left, right } = subdivideCubic(curSeg[0], curSeg[1], curSeg[2], curSeg[3], localT);
          newPts.push(createPoint(left[0].x, left[0].y, curStartType, curStartHandleIn, { dx: left[1].x - left[0].x, dy: left[1].y - left[0].y }));
          curStartHandleIn = { dx: left[2].x - left[3].x, dy: left[2].y - left[3].y };
          curStartType = 'smooth';
          curSeg = right;
          prevT = t;
        }
        newPts.push(createPoint(curSeg[0].x, curSeg[0].y, curStartType, curStartHandleIn, { dx: curSeg[1].x - curSeg[0].x, dy: curSeg[1].y - curSeg[0].y }));
        b.handleIn = { dx: curSeg[2].x - b.x, dy: curSeg[2].y - b.y };
      }
      if (!contour.closed) newPts.push(pts[pts.length - 1]);
      return { closed: contour.closed, points: newPts, ...(contour.meta ? { meta: contour.meta } : {}) };
    });
  }

  function sampleContourPolygon(contour, samplesPerSeg = 10) {
    const pts = contour?.points || [];
    if (pts.length < 2) return [];
    const out = [];
    const segCount = contour.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const p0 = { x: a.x, y: a.y };
      const p1 = { x: a.x + (a.handleOut?.dx || 0), y: a.y + (a.handleOut?.dy || 0) };
      const p2 = { x: b.x + (b.handleIn?.dx || 0), y: b.y + (b.handleIn?.dy || 0) };
      const p3 = { x: b.x, y: b.y };
      for (let s = 0; s < samplesPerSeg; s++) out.push(evalCubic(p0, p1, p2, p3, s / samplesPerSeg));
    }
    return out;
  }

  function signedContourArea(contour, samplesPerSeg = 8) {
    const sampled = sampleContourPolygon(contour, samplesPerSeg);
    if (sampled.length < 3) return 0;
    let area = 0;
    for (let i = 0; i < sampled.length; i++) {
      const cur = sampled[i], nxt = sampled[(i + 1) % sampled.length];
      area += cur.x * nxt.y - nxt.x * cur.y;
    }
    return area * 0.5;
  }

  function reverseContourWinding(contour) {
    const pts = cloneContours([contour])[0].points;
    if (pts.length < 2) return contour;
    const rev = pts.reverse().map((p) => ({
      ...p,
      handleIn: { dx: p.handleOut?.dx || 0, dy: p.handleOut?.dy || 0 },
      handleOut: { dx: p.handleIn?.dx || 0, dy: p.handleIn?.dy || 0 }
    }));
    return { closed: contour.closed, points: rev, ...(contour.meta ? { meta: contour.meta } : {}) };
  }

  function normalizeLayeredDirections(contours, opts = {}) {
    const cutoutHoles = Boolean(opts.cutoutHoles);
    const list = cloneContours(contours);
    return list.map((c) => {
      if (!c.closed || (c.points || []).length < 3) return c;
      const area = signedContourArea(c);
      const isHole = cutoutHoles && Boolean(c.meta?.isHole);
      const shouldBeCW = !isHole;
      if (shouldBeCW && area > 0) return reverseContourWinding(c);
      if (!shouldBeCW && area < 0) return reverseContourWinding(c);
      return c;
    });
  }

  function correctContourDirections(contours, opts = {}) {
    return normalizeLayeredDirections(contours, opts);
  }

  function getContoursBoundingBox(contours) {
    let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
    for (const c of contours || []) {
      for (const p of sampleContourPolygon(c, 10)) {
        if (p.x < xMin) xMin = p.x; if (p.x > xMax) xMax = p.x;
        if (p.y < yMin) yMin = p.y; if (p.y > yMax) yMax = p.y;
      }
      for (const pt of c.points || []) {
        if (pt.x < xMin) xMin = pt.x; if (pt.x > xMax) xMax = pt.x;
        if (pt.y < yMin) yMin = pt.y; if (pt.y > yMax) yMax = pt.y;
      }
    }
    if (!Number.isFinite(xMin)) return { xMin: 0, yMin: 0, xMax: 0, yMax: 0, width: 0, height: 0 };
    return { xMin: Math.round(xMin), yMin: Math.round(yMin), xMax: Math.round(xMax), yMax: Math.round(yMax), width: Math.round(xMax - xMin), height: Math.round(yMax - yMin) };
  }

  function transformContours(contours, opts = {}) {
    const dx = Number(opts.dx || 0), dy = Number(opts.dy || 0);
    const sx = opts.sx !== undefined ? Number(opts.sx) : 1, sy = opts.sy !== undefined ? Number(opts.sy) : 1;
    const rotRad = ((Number(opts.rotateDeg || 0)) * Math.PI) / 180;
    const skewTan = Math.tan(((Number(opts.skewDeg || 0)) * Math.PI) / 180);
    const originX = Number(opts.originX || 0), originY = Number(opts.originY || 0);
    const grid = Number(opts.roundToGrid || 1);
    const cosA = Math.cos(rotRad), sinA = Math.sin(rotRad);

    const xformPt = (x, y) => {
      let lx = (x - originX) * sx, ly = (y - originY) * sy;
      lx += ly * skewTan;
      const rx = lx * cosA - ly * sinA, ry = lx * sinA + ly * cosA;
      const fx = rx + originX + dx, fy = ry + originY + dy;
      return {
        x: grid > 1 ? Math.round(fx / grid) * grid : Math.round(fx),
        y: grid > 1 ? Math.round(fy / grid) * grid : Math.round(fy)
      };
    };

    return cloneContours(contours).map((c) => ({
      closed: c.closed,
      ...(c.meta ? { meta: c.meta } : {}),
      points: (c.points || []).map((p) => {
        const main = xformPt(p.x, p.y);
        const hInAbs = xformPt(p.x + (p.handleIn?.dx || 0), p.y + (p.handleIn?.dy || 0));
        const hOutAbs = xformPt(p.x + (p.handleOut?.dx || 0), p.y + (p.handleOut?.dy || 0));
        return createPoint(main.x, main.y, p.type, { dx: hInAbs.x - main.x, dy: hInAbs.y - main.y }, { dx: hOutAbs.x - main.x, dy: hOutAbs.y - main.y });
      })
    }));
  }

  function simplifyContours(contours, tolerance = 18) {
    const tol = Math.max(4, Number(tolerance) || 18);
    return cloneContours(contours).map((c) => {
      const pts = c.points || [];
      if (pts.length <= 4) return c;
      const openSeq = c.closed ? [...pts, pts[0]] : pts;
      const reduced = ramerDouglasPeucker(openSeq, tol);
      const nextPts = c.closed ? reduced.slice(0, -1) : reduced;
      return createContour(nextPts.length >= 3 ? nextPts : pts, c.closed, c.meta);
    });
  }

  function expandStrokeContours(contours, opts = {}) {
    const width = Math.max(8, Number(opts.width || 65));
    const halfW = width * 0.5;
    const nibAngleRad = ((Number(opts.nibAngleDeg || 0)) * Math.PI) / 180;
    const isCalligraphic = Boolean(opts.calligraphic);
    const out = [];

    for (const c of contours || []) {
      const sampled = sampleContourPolygon(c, 8);
      if (sampled.length < 2) continue;
      const outer = [], inner = [];
      for (let i = 0; i < sampled.length; i++) {
        const prev = sampled[Math.max(0, i - 1)], next = sampled[Math.min(sampled.length - 1, i + 1)];
        const dx = next.x - prev.x, dy = next.y - prev.y, len = Math.hypot(dx, dy) || 1;
        let nx = -dy / len, ny = dx / len, r = halfW;
        if (isCalligraphic) {
          const ang = Math.atan2(dy, dx);
          r = halfW * (0.3 + 0.7 * Math.abs(Math.sin(ang - nibAngleRad)));
          nx = Math.cos(nibAngleRad + Math.PI * 0.5);
          ny = Math.sin(nibAngleRad + Math.PI * 0.5);
        }
        outer.push({ x: sampled[i].x + nx * r, y: sampled[i].y + ny * r });
        inner.push({ x: sampled[i].x - nx * r, y: sampled[i].y - ny * r });
      }
      const ring = ramerDouglasPeucker([...outer, ...inner.reverse()], 18);
      const bez = polylineRingToBezierContour(ring, true, 0.32, c.meta);
      if (bez) out.push(bez);
    }
    return normalizeLayeredDirections(out, { cutoutHoles: Boolean(opts.cutoutHoles) });
  }

  function booleanContours(contours, op = 'union') {
    const list = cloneContours(contours);
    if (!list.length) return [];
    if (op === 'union' || op === 'overlap') return normalizeLayeredDirections(list, { cutoutHoles: false });
    if (op === 'cutout-holes') return normalizeLayeredDirections(list, { cutoutHoles: true });

    const N = 160, scale = N / DEFAULT_UPM, baseY = DEFAULT_ASCENDER;
    const rasterize = (subset) => {
      const canvas = document.createElement('canvas');
      canvas.width = N; canvas.height = N;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, N, N);
      drawContoursOnCanvas2D(ctx, subset, (fx, fy) => ({ x: fx * scale, y: (baseY - fy) * scale }), { fill: true, fillColor: '#ffffff', stroke: false, layered: true });
      return ctx.getImageData(0, 0, N, N).data;
    };

    const a = rasterize([list[0]]);
    const b = rasterize(list.slice(1));
    const mask = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const inA = a[i * 4] > 127, inB = b[i * 4] > 127;
      mask[i] = op === 'intersect' ? (inA && inB ? 1 : 0) : (inA && !inB ? 1 : 0);
    }

    const adj = new Map();
    const addEdge = (x1, y1, x2, y2) => {
      const k = `${x1},${y1}`;
      if (!adj.has(k)) adj.set(k, []);
      adj.get(k).push({ x1, y1, x2, y2, used: false });
    };
    const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : mask[y * N + x]);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!at(x, y)) continue;
        if (!at(x, y - 1)) addEdge(x, y, x + 1, y);
        if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
        if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
        if (!at(x - 1, y)) addEdge(x, y + 1, x, y);
      }
    }

    const resultContours = [];
    for (const edgeList of adj.values()) {
      for (const start of edgeList) {
        if (start.used) continue;
        const pts = [{ x: start.x1, y: start.y1 }];
        let cur = start;
        while (cur && !cur.used) {
          cur.used = true;
          pts.push({ x: cur.x2, y: cur.y2 });
          cur = (adj.get(`${cur.x2},${cur.x2}`) || []).find((e) => !e.used) || null;
        }
        if (pts.length < 8) continue;
        pts.pop();
        const mapped = pts.map((p) => ({ x: p.x / scale, y: baseY - p.y / scale }));
        const reduced = ramerDouglasPeucker([...mapped, mapped[0]], 18).slice(0, -1);
        const bez = polylineRingToBezierContour(reduced, true, 0.35);
        if (bez) resultContours.push(bez);
      }
    }
    return resultContours.length ? normalizeLayeredDirections(resultContours, { cutoutHoles: false }) : list;
  }

  function generateHandwritingVariantContours(contours, opts = {}) {
    let s = (Number(opts.seed || 1) >>> 0) || 1;
    const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const bbox = getContoursBoundingBox(contours);
    const cx = (bbox.xMin + bbox.xMax) * 0.5, cy = (bbox.yMin + bbox.yMax) * 0.5;
    const dy = (rng() - 0.5) * 2 * Number(opts.baselineJitter ?? 14);
    const sAmt = (rng() - 0.5) * 2 * Number(opts.scaleJitter ?? 0.04);
    const skewDeg = (rng() - 0.5) * 2 * Number(opts.slantJitter ?? 2.2);
    return transformContours(contours, { dx: 0, dy, sx: 1 + sAmt, sy: 1 + sAmt, skewDeg, originX: cx, originY: cy });
  }

  function polylineRingToBezierContour(ringPts, closed = true, smoothness = 0.35, meta = null) {
    if (!ringPts || ringPts.length < 3) return null;
    const pts = ringPts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    const n = pts.length, k = Math.max(0.1, Math.min(0.55, Number(smoothness) || 0.35));
    const bezPts = pts.map((cur, i) => {
      const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
      const tx = (next.x - prev.x) * k * 0.5, ty = (next.y - prev.y) * k * 0.5;
      return createPoint(cur.x, cur.y, 'smooth', { dx: -tx, dy: -ty }, { dx: tx, dy: ty });
    });
    return createContour(bezPts, closed, meta);
  }

  /**
   * Resolves the effective through-line axis & offset for a given writing direction.
   * Ensures horizontal scripts use horizontal bars and vertical scripts use vertical spines.
   */
  function resolveThroughLineForDirection(throughCfg, direction = 'horizontal-ltr') {
    const cfg = throughCfg || { mode: 'none' };
    if (!cfg.mode || cfg.mode === 'none') {
      return { active: false, axis: 'horizontal', offsetUpm: 720, thicknessUpm: 55 };
    }
    const isVerticalDir = direction === 'vertical-lr' || direction === 'vertical-rl';
    const isRtl = direction === 'horizontal-rtl' || direction === 'vertical-rl';

    let axis = cfg.axis || (cfg.mode === 'mongolian-spine' ? 'vertical' : 'horizontal');
    if (cfg.mode === 'hindi-top') axis = 'horizontal';
    if (cfg.mode === 'mongolian-spine') axis = 'vertical';
    if (cfg.mode === 'custom' && !cfg.axis) axis = isVerticalDir ? 'vertical' : 'horizontal';

    // If user explicitly switched direction between horizontal and vertical, align axis to match
    if (cfg.mode !== 'custom') {
      axis = isVerticalDir ? 'vertical' : 'horizontal';
    }

    let offsetUpm = Number(cfg.offsetUpm);
    if (!Number.isFinite(offsetUpm)) {
      offsetUpm = axis === 'vertical' ? (direction === 'vertical-rl' ? 560 : 380) : 720;
    } else if (axis === 'vertical' && direction === 'vertical-rl' && offsetUpm < 450) {
      offsetUpm = 1000 - offsetUpm;
    }

    return {
      active: true,
      axis,
      isRtl,
      offsetUpm: Math.round(offsetUpm),
      thicknessUpm: Math.max(10, Math.round(Number(cfg.thicknessUpm) || 55))
    };
  }

  function realignStrokesToContours(rawStrokes, toFontPt, styleOpts = {}) {
    const nibAngleRad = ((Number(styleOpts.nibAngleDeg || 25)) * Math.PI) / 180;
    const nibRatio = Math.max(0.15, Math.min(1.0, Number(styleOpts.nibRatio ?? 0.45)));
    const closeLoops = styleOpts.closeCircles !== false;
    const cutoutHoles = Boolean(styleOpts.cutoutHoles);
    const direction = styleOpts.direction || 'horizontal-ltr';
    const tl = resolveThroughLineForDirection(styleOpts.throughLine, direction);
    const snapRadius = Number(styleOpts.connectRadiusUpm ?? 95);

    const spines = [];
    for (const st of rawStrokes || []) {
      if (st.tool === 'eraser' || !st.points || !st.points.length) continue;
      let pts = st.points.map((p) => toFontPt(p.x, p.y));
      const baseHalfW = Math.max(18, (Number(st.size) || 8) * 5.2);

      if (pts.length === 1) {
        spines.push({ pts, halfW: baseHalfW, kind: 'dot', closed: true });
        continue;
      }

      const simplified = ramerDouglasPeucker(pts, 16);
      pts = simplified.length >= 2 ? simplified : [pts[0], pts[pts.length - 1]];

      const start = pts[0], end = pts[pts.length - 1];
      const chordLen = Math.hypot(end.x - start.x, end.y - start.y);
      const maxDev = pts.reduce((m, p) => Math.max(m, perpDistance(p, start, end)), 0);
      const isStraight = chordLen > 120 && maxDev < chordLen * 0.14;
      const endDist = Math.hypot(end.x - start.x, end.y - start.y);
      const isClosedLoop = closeLoops && !isStraight && pts.length >= 4 && endDist < Math.max(180, chordLen * 0.65);

      let kind = 'curve';
      if (isStraight) {
        const dx = Math.abs(end.x - start.x), dy = Math.abs(end.y - start.y);
        if (dy > dx * 2.5) {
          kind = 'vertical-spine';
          let meanX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
          if (tl.active && tl.axis === 'vertical' && Math.abs(meanX - tl.offsetUpm) < 190) {
            meanX = tl.offsetUpm;
          }
          pts = pts.map((p) => ({ x: Math.round(meanX), y: Math.round(p.y) }));
        } else if (dx > dy * 2.5) {
          kind = 'horizontal-bar';
          let meanY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
          if (tl.active && tl.axis === 'horizontal' && Math.abs(meanY - tl.offsetUpm) < 190) {
            meanY = tl.offsetUpm;
          }
          pts = pts.map((p) => ({ x: Math.round(p.x), y: Math.round(meanY) }));
        }
      } else if (isClosedLoop) {
        kind = 'closed-arc';
        pts[pts.length - 1] = { x: pts[0].x, y: pts[0].y };
      }

      const uniformHalfW =
        tl.active &&
        ((kind === 'vertical-spine' && tl.axis === 'vertical') || (kind === 'horizontal-bar' && tl.axis === 'horizontal'))
          ? Math.max(baseHalfW, tl.thicknessUpm * 0.5)
          : baseHalfW;

      spines.push({ pts, halfW: uniformHalfW, kind, closed: isClosedLoop });
    }

    for (let i = 0; i < spines.length; i++) {
      const a = spines[i];
      if (a.closed || a.pts.length < 2) continue;
      for (const endIdx of [0, a.pts.length - 1]) {
        const ep = a.pts[endIdx];
        let best = null, bestDist = snapRadius;
        for (let j = 0; j < spines.length; j++) {
          if (i === j) continue;
          for (const qp of spines[j].pts) {
            const d = Math.hypot(ep.x - qp.x, ep.y - qp.y);
            if (d > 1 && d < bestDist) { bestDist = d; best = qp; }
          }
        }
        if (best) a.pts[endIdx] = { x: best.x, y: best.y };
      }
    }

    const contours = [];
    for (const sp of spines) {
      const pts = sp.pts, halfW = sp.halfW;
      if (sp.kind === 'dot') {
        const c = pts[0];
        const ring = Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return { x: c.x + Math.cos(a) * halfW, y: c.y + Math.sin(a) * halfW };
        });
        const bez = polylineRingToBezierContour(ring, true, 0.42, { kind: sp.kind });
        if (bez) contours.push(bez);
        continue;
      }

      const outer = [], inner = [];
      for (let i = 0; i < pts.length; i++) {
        const prev = pts[i === 0 ? (sp.closed ? pts.length - 2 : 0) : i - 1];
        const next = pts[i === pts.length - 1 ? (sp.closed ? 1 : pts.length - 1) : i + 1];
        const dx = next.x - prev.x, dy = next.y - prev.y, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const ang = Math.atan2(dy, dx);
        const r = sp.kind === 'vertical-spine' || sp.kind === 'horizontal-bar'
          ? halfW
          : halfW * (nibRatio + (1 - nibRatio) * Math.abs(Math.sin(ang - nibAngleRad)));
        outer.push({ x: pts[i].x + nx * r, y: pts[i].y + ny * r });
        inner.push({ x: pts[i].x - nx * r, y: pts[i].y - ny * r });
      }

      if (sp.closed && outer.length >= 4) {
        outer.pop(); inner.pop();
        const oRing = ramerDouglasPeucker([...outer, outer[0]], 18).slice(0, -1);
        const oBez = polylineRingToBezierContour(oRing, true, 0.46, { kind: sp.kind });
        if (oBez) contours.push(oBez);
        if (cutoutHoles) {
          const iRing = ramerDouglasPeucker([...inner.reverse(), inner[0]], 18).slice(0, -1);
          const iBez = polylineRingToBezierContour(iRing, true, 0.46, { kind: `${sp.kind}-inner`, isHole: true });
          if (iBez) contours.push(iBez);
        }
      } else {
        const ring = ramerDouglasPeucker([...outer, ...inner.reverse()], 20);
        const smooth = sp.kind === 'curve' ? 0.42 : 0.16;
        const bez = polylineRingToBezierContour(ring, true, smooth, { kind: sp.kind });
        if (bez) contours.push(bez);
      }
    }

    return normalizeLayeredDirections(contours, { cutoutHoles });
  }

  function strokesToFontContoursWithMapper(rawStrokes, toFontPt, styleOpts = {}) {
    return realignStrokesToContours(rawStrokes, toFontPt, styleOpts);
  }

  function freehandStrokesToFontContours(rawStrokes, styleOpts = {}) {
    const canvasSize = Number(styleOpts.canvasSize || 260);
    const baseYCanvas = Number(styleOpts.baseY || 190);
    const scale = DEFAULT_UPM / canvasSize;
    return realignStrokesToContours(rawStrokes, (x, y) => ({ x: x * scale, y: (baseYCanvas - y) * scale }), styleOpts);
  }

  function ensureThroughLineConfig(cl) {
    if (!cl.throughLine || typeof cl.throughLine !== 'object') {
      cl.throughLine = { mode: 'none', axis: 'horizontal', offsetUpm: 720, thicknessUpm: 55, connectAcrossWord: true };
    }
    return cl.throughLine;
  }

  function ensurePositionVariants(glyph) {
    if (!glyph || typeof glyph !== 'object') return {};
    if (!glyph.positionVariants || typeof glyph.positionVariants !== 'object') {
      glyph.positionVariants = { isol: null, init: null, medi: null, fina: null };
    }
    return glyph.positionVariants;
  }

  function setGlyphPositionVariant(glyph, position, contours, dataUrl = '') {
    const pos = VALID_POSITIONS.includes(position) ? position : 'isol';
    const pv = ensurePositionVariants(glyph);
    pv[pos] = { contours: cloneContours(contours || []), dataUrl: dataUrl || '' };
    return pv[pos];
  }

  function drawContoursOnCanvas2D(ctx, contours, toScreenPt, opts = {}) {
    if (!ctx || !Array.isArray(contours) || !contours.length) return;
    const fillColor = opts.fillColor || 'rgba(15, 23, 42, 0.88)';
    const strokeColor = opts.strokeColor || '#0284c7';
    const lineWidth = opts.lineWidth || 1.5;

    for (const c of contours) {
      const pts = c.points || [];
      if (!pts.length) continue;
      ctx.save();
      ctx.beginPath();
      const p0s = toScreenPt(pts[0].x, pts[0].y);
      ctx.moveTo(p0s.x, p0s.y);
      const segCount = c.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < segCount; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const c1 = toScreenPt(a.x + (a.handleOut?.dx || 0), a.y + (a.handleOut?.dy || 0));
        const c2 = toScreenPt(b.x + (b.handleIn?.dx || 0), b.y + (b.handleIn?.dy || 0));
        const p3 = toScreenPt(b.x, b.y);
        ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, p3.x, p3.y);
      }
      if (c.closed) ctx.closePath();

      if (opts.fill !== false) {
        ctx.fillStyle = c.meta?.isHole ? '#ffffff' : fillColor;
        ctx.fill(c.meta?.isHole ? 'evenodd' : 'nonzero');
      }
      if (opts.stroke !== false) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function createStarterGlyphContours(kind = 'ring') {
    if (kind === 'ring') {
      const outer = [
        createPoint(340, 680, 'smooth', { dx: 180, dy: 0 }, { dx: -180, dy: 0 }),
        createPoint(90, 340, 'smooth', { dx: 0, dy: 180 }, { dx: 0, dy: -180 }),
        createPoint(340, 0, 'smooth', { dx: -180, dy: 0 }, { dx: 180, dy: 0 }),
        createPoint(590, 340, 'smooth', { dx: 0, dy: -180 }, { dx: 0, dy: 180 })
      ];
      return normalizeLayeredDirections([createContour(outer, true)], { cutoutHoles: false });
    }
    return [];
  }

  return {
    DEFAULT_UPM, DEFAULT_ASCENDER, DEFAULT_DESCENDER, DEFAULT_X_HEIGHT, DEFAULT_CAP_HEIGHT, VALID_POSITIONS,
    cloneContours, createPoint, createContour, enforceNodeConstraints, evalCubic, subdivideCubic,
    ramerDouglasPeucker, addExtremaToContours, signedContourArea, reverseContourWinding,
    normalizeLayeredDirections, correctContourDirections, getContoursBoundingBox, transformContours,
    simplifyContours, expandStrokeContours, booleanContours, generateHandwritingVariantContours,
    polylineRingToBezierContour, resolveThroughLineForDirection, realignStrokesToContours,
    strokesToFontContoursWithMapper, freehandStrokesToFontContours, ensureThroughLineConfig,
    ensurePositionVariants, setGlyphPositionVariant, drawContoursOnCanvas2D, createStarterGlyphContours
  };
})();