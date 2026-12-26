// web/app/visual_syntax_canvas.js
// Interactive SVG/HTML Hybrid Canvas for the 7-Formalism Visual Syntax Creator:
//   - Pan & Zoom (wheel + drag background + fit/reset)
//   - Drag-to-reposition nodes (persisting manual node.pos) + Reset Auto-Layout
//   - 5 Auto-Layout Engines:
//       1. Top-Down Tree (HPSG, MP/PSG)
//       2. Mirrored RRG Dual-Projection (Constituent above, Operator below)
//       3. Bottom-Up Proof-Tree (CCG & Montague <e,t> with horizontal inference bars)
//       4. Horizontal Pregroup String Diagram (atomic adjoints + nested contraction cups)
//       5. Nested Construction Grammar (CxG) Form-Meaning Boxes
//   - Click-to-add Daughter, Wrap in Mother, Movement Arc, Agree, Binding, SLASH,
//     Operator Link, Pregroup Contraction Cup, and Lambda-Bind edges
//   - Live Re-entrancy Tag Highlighting ([1], [2], [A], _i) across AVMs, nodes & edges

window.VisualSyntaxCanvas = (() => {
  const EDGE_COLORS = {
    dominance: '#475569',
    movement: '#dc2626',
    agree: '#d97706',
    binding: '#0d9488',
    'slash-percolation': '#7c3aed',
    'operator-link': '#0284c7',
    'pregroup-cup': '#2563eb',
    'lambda-bind': '#4f46e5'
  };

  const TOOL_TO_EDGE = {
    'add-movement': 'movement',
    'add-agree': 'agree',
    'add-binding': 'binding',
    'add-slash': 'slash-percolation',
    'add-operator': 'operator-link',
    'add-cup': 'pregroup-cup',
    'add-lambda': 'lambda-bind'
  };

  const instances = new WeakMap();

  function escXml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function schema() {
    return window.VisualSyntaxSchema;
  }

  // ==================== HPSG AVM & TAG HELPERS ====================

  function extractInlineTags(str) {
    const out = [];
    const re = /\[([A-Za-z0-9_]+)\]/g;
    let m;
    while ((m = re.exec(String(str || ''))) !== null) {
      out.push(m[1]);
    }
    return out;
  }

  function collectNodeTags(node) {
    const tags = new Set();
    if (node.index) tags.add(String(node.index).trim());
    if (node.cxgSpec?.coIndex) tags.add(String(node.cxgSpec.coIndex).trim());

    const walkAvm = (avm) => {
      if (!avm) return;
      if (avm.tag) tags.add(String(avm.tag).trim());
      for (const r of avm.rows || []) {
        if (r.tag) tags.add(String(r.tag).trim());
        for (const t of extractInlineTags(r.value)) tags.add(t);
        if (r.valType === 'avm' && r.subAvm) walkAvm(r.subAvm);
      }
    };
    walkAvm(node.avm);
    return tags;
  }

  function flattenAvmLines(avm, indent = 0) {
    if (!avm) return [];
    const lines = [];
    const pad = '  '.repeat(indent);
    if (avm.type || avm.tag) {
      lines.push({
        kind: 'header',
        text: `${pad}${avm.tag ? `[${avm.tag}] ` : ''}${avm.type || ''}`,
        tags: avm.tag ? [String(avm.tag).trim()] : []
      });
    }
    for (const r of avm.rows || []) {
      const rowTags = [];
      if (r.tag) rowTags.push(String(r.tag).trim());
      for (const it of extractInlineTags(r.value)) rowTags.push(it);
      const tagStr = r.tag ? `[${r.tag}] ` : '';

      if (r.valType === 'avm' && r.subAvm) {
        lines.push({ kind: 'row', text: `${pad}${r.attr}: ${tagStr}[${r.subAvm.type || ''}`, tags: rowTags });
        lines.push(...flattenAvmLines(r.subAvm, indent + 1));
        lines.push({ kind: 'row', text: `${pad}]`, tags: [] });
      } else {
        lines.push({ kind: 'row', text: `${pad}${r.attr}: ${tagStr}${r.value}`, tags: rowTags });
      }
    }
    return lines;
  }

  function formatPregroupAtom(pt) {
    const adjs = (pt?.adjoints || []).join('');
    return { base: pt?.base || 'n', sup: adjs };
  }

  // ==================== TREE HIERARCHY BUILDER ====================

  function buildHierarchy(doc) {
    const nodeMap = new Map((doc.nodes || []).map((n) => [n.id, n]));
    const childrenMap = new Map();
    const hasParent = new Set();

    for (const n of doc.nodes || []) childrenMap.set(n.id, []);
    for (const e of doc.edges || []) {
      if (e.type !== 'dominance') continue;
      if (nodeMap.has(e.from) && nodeMap.has(e.to)) {
        childrenMap.get(e.from).push({ node: nodeMap.get(e.to), edge: e });
        hasParent.add(e.to);
      }
    }

    const roots = [];
    if (doc.rootId && nodeMap.has(doc.rootId)) {
      roots.push(nodeMap.get(doc.rootId));
    }
    for (const n of doc.nodes || []) {
      if (!hasParent.has(n.id) && !roots.some((r) => r.id === n.id)) {
        roots.push(n);
      }
    }
    return { nodeMap, childrenMap, roots };
  }

  // ==================== NODE MEASUREMENT ====================

  function measureNode(node, formalism, viewOpts) {
    const showAvms = viewOpts.showAvms && (formalism === 'hpsg' || Boolean(node.avm?.rows?.length));
    const avmLines = showAvms && node.avm ? flattenAvmLines(node.avm) : [];
    const hasFusional = Boolean(viewOpts.showFusional && node.fusionalMorphology?.surface);

    if (formalism === 'pregroup') {
      const atoms = node.pregroupTypes?.length ? node.pregroupTypes : [{ base: node.label || 'n', adjoints: [] }];
      const atomSpacing = 44;
      const w = Math.max(88, atoms.length * atomSpacing + 24, (node.word || '').length * 8 + 28);
      const h = hasFusional ? 94 : 66;
      return { w, h, avmLines: [], atoms, atomSpacing };
    }

    if (formalism === 'cxg') {
      const formTxt = node.cxgSpec?.formPole || node.label || '';
      const meanTxt = node.cxgSpec?.meaningPole || '';
      const pragTxt = node.cxgSpec?.pragmaticsPole || '';
      const maxLen = Math.max(formTxt.length, meanTxt.length, pragTxt.length, (node.label || '').length, (node.word || '').length);
      const w = Math.max(150, Math.min(340, maxLen * 7.1 + 32));
      const h = 44 + (meanTxt ? 18 : 0) + (pragTxt ? 16 : 0) + (node.word ? 18 : 0) + (hasFusional ? 22 : 0);
      return { w, h, avmLines: [] };
    }

    if (formalism === 'ccg' || formalism === 'montague') {
      const mainText = formalism === 'ccg' ? (node.ccgCat || node.label) : node.label;
      const semText = node.montagueSpec?.semType ? `: ${node.montagueSpec.semType}` : '';
      const lamText = node.montagueSpec?.lambdaExpr || '';
      const maxLen = Math.max(
        (mainText + semText).length,
        lamText.length,
        (node.word || '').length
      );
      const w = Math.max(104, Math.min(320, maxLen * 7.2 + 28));
      const h = 30 + (lamText ? 16 : 0) + (node.word ? 22 : 0) + (hasFusional ? 22 : 0);
      return { w, h, avmLines: [] };
    }

    // HPSG, MP, RRG
    const featLine = node.features?.length ? node.features.join(' ') : '';
    const rrgLine = formalism === 'rrg' && node.rrg?.macrorole && node.rrg.macrorole !== 'NONE' ? `[${node.rrg.macrorole}]` : '';
    const maxChars = Math.max(
      (node.label || '').length + (node.index ? 3 : 0),
      featLine.length,
      rrgLine.length,
      (node.word || '').length,
      ...avmLines.map((l) => l.text.length)
    );
    const w = Math.max(showAvms && avmLines.length ? 156 : 92, Math.min(360, maxChars * 6.9 + 28));
    let h = 30;
    if (featLine) h += 15;
    if (rrgLine) h += 14;
    if (avmLines.length) h += avmLines.length * 14.5 + 14;
    return { w, h, avmLines, featLine, rrgLine };
  }

  // ==================== 5 AUTO-LAYOUT ENGINES ====================

  function computeLayout(doc, viewOpts) {
    const formalism = doc.formalism || 'hpsg';
    const layoutKind = schema()?.FORMALISM_META?.[formalism]?.layout || 'tree-top-down';
    const boxes = new Map();
    const positions = new Map();
    const atomAnchors = new Map(); // `${nodeId}:${atomIdx}` -> { x, y }

    for (const n of doc.nodes || []) {
      boxes.set(n.id, measureNode(n, formalism, viewOpts));
    }

    if (layoutKind === 'pregroup-linear') {
      layoutPregroup(doc, boxes, positions, atomAnchors);
    } else if (layoutKind === 'rrg-dual') {
      layoutRrgDual(doc, boxes, positions);
    } else if (layoutKind === 'proof-bottom-up') {
      layoutProofBottomUp(doc, boxes, positions);
    } else if (layoutKind === 'cxg-boxes') {
      layoutCxgBoxes(doc, boxes, positions);
    } else {
      layoutTopDownTree(doc, boxes, positions);
    }

    // Apply any user manual drag overrides
    for (const n of doc.nodes || []) {
      if (n.pos && Number.isFinite(n.pos.x) && Number.isFinite(n.pos.y)) {
        positions.set(n.id, { x: n.pos.x, y: n.pos.y });
      }
      // Recompute pregroup atom anchors after manual override
      if (layoutKind === 'pregroup-linear') {
        const pos = positions.get(n.id);
        const box = boxes.get(n.id);
        if (pos && box?.atoms) {
          const totalAtomW = (box.atoms.length - 1) * box.atomSpacing;
          const startX = pos.x - totalAtomW / 2;
          const atomY = pos.y + 10;
          box.atoms.forEach((_, idx) => {
            atomAnchors.set(`${n.id}:${idx}`, { x: startX + idx * box.atomSpacing, y: atomY });
          });
        }
      }
    }

    // Compute bounding box
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of doc.nodes || []) {
      const p = positions.get(n.id);
      const b = boxes.get(n.id);
      if (!p || !b) continue;
      minX = Math.min(minX, p.x - b.w / 2 - 40);
      minY = Math.min(minY, p.y - b.h / 2 - 40);
      maxX = Math.max(maxX, p.x + b.w / 2 + 60);
      maxY = Math.max(maxY, p.y + b.h / 2 + (n.word ? 85 : 50) + (layoutKind === 'pregroup-linear' ? 110 : 0));
    }
    if (!Number.isFinite(minX)) {
      return { boxes, positions, atomAnchors, width: 820, height: 420, layoutKind };
    }
    return {
      boxes,
      positions,
      atomAnchors,
      width: Math.max(820, maxX - Math.min(0, minX) + 60),
      height: Math.max(420, maxY - Math.min(0, minY) + 60),
      layoutKind
    };
  }

  function layoutTopDownTree(doc, boxes, positions) {
    const { childrenMap, roots } = buildHierarchy(doc);
    const spans = new Map();
    const visited = new Set();
    const hGap = 28;
    const vGap = 54;

    const calcSpan = (id) => {
      if (visited.has(id)) return 120;
      visited.add(id);
      const box = boxes.get(id) || { w: 100, h: 36 };
      const kids = childrenMap.get(id) || [];
      if (!kids.length) {
        const s = Math.max(120, box.w + hGap);
        spans.set(id, s);
        return s;
      }
      const sum = kids.reduce((acc, k) => acc + calcSpan(k.node.id), 0);
      const s = Math.max(box.w + hGap, sum);
      spans.set(id, s);
      return s;
    };

    const placed = new Set();
    const place = (id, leftX, topY) => {
      if (placed.has(id)) return;
      placed.add(id);
      const box = boxes.get(id) || { w: 100, h: 36 };
      const span = spans.get(id) || box.w + hGap;
      positions.set(id, { x: leftX + span / 2, y: topY + box.h / 2 });

      const kids = childrenMap.get(id) || [];
      let curX = leftX;
      const nextTop = topY + box.h + vGap;
      for (const k of kids) {
        place(k.node.id, curX, nextTop);
        curX += spans.get(k.node.id) || 120;
      }
    };

    let rootX = 40;
    for (const r of roots) {
      calcSpan(r.id);
      place(r.id, rootX, 36);
      rootX += (spans.get(r.id) || 160) + 40;
    }
  }

  function layoutRrgDual(doc, boxes, positions) {
    const constituentNodes = (doc.nodes || []).filter((n) => n.rrg?.projection !== 'operator');
    const operatorNodes = (doc.nodes || []).filter((n) => n.rrg?.projection === 'operator');

    // Lay out constituent projection top-down
    const subDoc = {
      ...doc,
      nodes: constituentNodes,
      edges: (doc.edges || []).filter((e) => e.type === 'dominance')
    };
    layoutTopDownTree(subDoc, boxes, positions);

    // Find lowest constituent Y to establish the mirror baseline
    let maxConstY = 220;
    for (const n of constituentNodes) {
      const p = positions.get(n.id);
      const b = boxes.get(n.id);
      if (p && b) maxConstY = Math.max(maxConstY, p.y + b.h / 2 + (n.word ? 72 : 28));
    }

    const opBaseY = maxConstY + 64;
    const opLinks = (doc.edges || []).filter((e) => e.type === 'operator-link');

    operatorNodes.forEach((op, idx) => {
      const link = opLinks.find((e) => e.from === op.id || e.to === op.id);
      const targetId = link ? (link.from === op.id ? link.to : link.from) : null;
      const targetPos = targetId ? positions.get(targetId) : null;
      const x = targetPos ? targetPos.x : 110 + idx * 140;
      const layerDepth = op.rrg?.layer === 'CLAUSE' ? 1 : op.rrg?.layer === 'CORE' ? 0.5 : 0;
      positions.set(op.id, { x, y: opBaseY + layerDepth * 48 });
    });
  }

  function layoutProofBottomUp(doc, boxes, positions) {
    // Classic CCG / Montague derivation: lexical premises at top, reducing downward to root at bottom
    const { childrenMap, roots } = buildHierarchy(doc);
    const spans = new Map();
    const depths = new Map();
    const visited = new Set();
    const hGap = 24;
    const vGap = 48;

    const calcMetrics = (id) => {
      if (visited.has(id)) return { span: 120, height: 0 };
      visited.add(id);
      const box = boxes.get(id) || { w: 110, h: 36 };
      const kids = childrenMap.get(id) || [];
      if (!kids.length) {
        const s = Math.max(118, box.w + hGap);
        spans.set(id, s);
        depths.set(id, 0);
        return { span: s, height: 0 };
      }
      let sum = 0;
      let maxH = 0;
      for (const k of kids) {
        const m = calcMetrics(k.node.id);
        sum += m.span;
        maxH = Math.max(maxH, m.height);
      }
      const s = Math.max(box.w + hGap, sum);
      spans.set(id, s);
      depths.set(id, maxH + 1);
      return { span: s, height: maxH + 1 };
    };

    let rootX = 40;
    for (const r of roots) {
      const m = calcMetrics(r.id);
      const maxLevel = m.height;
      const placed = new Set();

      const place = (id, leftX) => {
        if (placed.has(id)) return;
        placed.add(id);
        const box = boxes.get(id) || { w: 110, h: 36 };
        const span = spans.get(id) || 120;
        const levelFromLeaves = depths.get(id) || 0;
        // Leaves at top (y small), root at bottom (y larger)
        const y = 60 + levelFromLeaves * (56 + vGap * 0.55);
        positions.set(id, { x: leftX + span / 2, y });

        const kids = childrenMap.get(id) || [];
        let curX = leftX;
        for (const k of kids) {
          place(k.node.id, curX);
          curX += spans.get(k.node.id) || 120;
        }
      };

      place(r.id, rootX);
      rootX += (spans.get(r.id) || 160) + 40;
      void maxLevel;
    }
  }

  function layoutPregroup(doc, boxes, positions, atomAnchors) {
    let curX = 60;
    const baseY = 92;
    for (const n of doc.nodes || []) {
      const box = boxes.get(n.id) || { w: 110, h: 66, atoms: [], atomSpacing: 44 };
      const cx = curX + box.w / 2;
      positions.set(n.id, { x: cx, y: baseY });

      const totalAtomW = (box.atoms.length - 1) * box.atomSpacing;
      const startX = cx - totalAtomW / 2;
      box.atoms.forEach((_, idx) => {
        atomAnchors.set(`${n.id}:${idx}`, { x: startX + idx * box.atomSpacing, y: baseY + 10 });
      });

      curX += box.w + 26;
    }
  }

  function layoutCxgBoxes(doc, boxes, positions) {
    // Nested / tiered box layout: root construction card on top, child slots horizontally below
    layoutTopDownTree(doc, boxes, positions);
  }

  // ==================== SVG RENDERING ====================

  function renderSvg(doc, layout, state) {
    const { boxes, positions, atomAnchors, width, height, layoutKind } = layout;
    const formalism = doc.formalism || 'hpsg';
    const hlTag = state.highlightedTag || '';
    const nodeMap = new Map((doc.nodes || []).map((n) => [n.id, n]));

    const defs = `
      <defs>
        ${Object.entries(EDGE_COLORS)
          .map(
            ([k, col]) => `
          <marker id="vs-arr-${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="${col}" />
          </marker>`
          )
          .join('')}
        <marker id="vs-arr-hl" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
        </marker>
      </defs>
    `;

    const domEdgesSvg = [];
    const specialEdgesSvg = [];
    const nodesSvg = [];

    // 1. Dominance edges (or CCG/Montague proof bars)
    if (layoutKind === 'proof-bottom-up') {
      const { childrenMap } = buildHierarchy(doc);
      for (const n of doc.nodes || []) {
        const kids = childrenMap.get(n.id) || [];
        if (!kids.length) continue;
        const p = positions.get(n.id);
        const b = boxes.get(n.id);
        if (!p || !b) continue;
        let minX = p.x - b.w / 2;
        let maxX = p.x + b.w / 2;
        for (const k of kids) {
          const kp = positions.get(k.node.id);
          const kb = boxes.get(k.node.id);
          if (kp && kb) {
            minX = Math.min(minX, kp.x - kb.w / 2);
            maxX = Math.max(maxX, kp.x + kb.w / 2);
          }
        }
        const barY = p.y - b.h / 2 - 10;
        const ruleLbl = n.montagueSpec?.compRule || n.rule || '';
        domEdgesSvg.push(`
          <line x1="${minX}" y1="${barY}" x2="${maxX}" y2="${barY}" stroke="#0f172a" stroke-width="2" />
          ${ruleLbl ? `<text x="${maxX + 6}" y="${barY + 4}" font-size="11" font-weight="700" font-family="Consolas,monospace" fill="#047857">${escXml(ruleLbl)}</text>` : ''}
        `);
      }
    } else {
      for (const e of doc.edges || []) {
        if (e.type !== 'dominance') continue;
        const p1 = positions.get(e.from);
        const b1 = boxes.get(e.from);
        const p2 = positions.get(e.to);
        const b2 = boxes.get(e.to);
        if (!p1 || !b1 || !p2 || !b2) continue;

        const y1 = p1.y + b1.h / 2;
        const y2 = p2.y - b2.h / 2;
        const isSelEdge = state.selectedEdgeId === e.id;
        domEdgesSvg.push(`
          <g class="vs-edge" data-eid="${escXml(e.id)}" style="cursor:pointer;">
            <line x1="${p1.x}" y1="${y1}" x2="${p2.x}" y2="${y2}" stroke="${isSelEdge ? '#2563eb' : '#475569'}" stroke-width="${isSelEdge ? 2.6 : 1.6}" />
            ${
              e.label
                ? `<text x="${(p1.x + p2.x) / 2 + 6}" y="${(y1 + y2) / 2}" font-size="10" font-weight="700" fill="#7c3aed">${escXml(e.label)}</text>`
                : ''
            }
          </g>
        `);
      }
    }

    // 2. Non-dominance edges (movement, agree, binding, slash, operator-link, pregroup-cup, lambda-bind)
    let cupIdx = 0;
    for (const e of doc.edges || []) {
      if (e.type === 'dominance') continue;
      const isSelEdge = state.selectedEdgeId === e.id;
      const isTagHl = Boolean(hlTag && e.coIndex && String(e.coIndex) === hlTag);
      const col = isTagHl ? '#f59e0b' : isSelEdge ? '#1d4ed8' : EDGE_COLORS[e.type] || '#64748b';
      const marker = isTagHl ? 'url(#vs-arr-hl)' : `url(#vs-arr-${e.type})`;
      const dash =
        e.type === 'agree' || e.type === 'operator-link' || e.type === 'binding'
          ? 'stroke-dasharray="5,4"'
          : e.type === 'slash-percolation' || e.type === 'lambda-bind'
          ? 'stroke-dasharray="3,2"'
          : '';

      if (e.type === 'pregroup-cup') {
        const a1 = atomAnchors.get(`${e.from}:${e.fromAtomIdx ?? 0}`) || positions.get(e.from);
        const a2 = atomAnchors.get(`${e.to}:${e.toAtomIdx ?? 0}`) || positions.get(e.to);
        if (!a1 || !a2) continue;
        const depth = 34 + Math.min(90, Math.abs(a2.x - a1.x) * 0.28) + (cupIdx % 3) * 14;
        cupIdx++;
        const startY = a1.y + 14;
        const endY = a2.y + 14;
        const cY = Math.max(startY, endY) + depth;
        const midX = (a1.x + a2.x) / 2;
        specialEdgesSvg.push(`
          <g class="vs-edge" data-eid="${escXml(e.id)}" style="cursor:pointer;">
            <path d="M ${a1.x} ${startY} C ${a1.x} ${cY}, ${a2.x} ${cY}, ${a2.x} ${endY}" fill="none" stroke="${col}" stroke-width="${isSelEdge || isTagHl ? 2.8 : 2}" />
            ${e.label ? `<text x="${midX}" y="${cY - 4}" text-anchor="middle" font-size="10" font-family="Consolas,monospace" font-weight="700" fill="${col}">${escXml(e.label)}</text>` : ''}
          </g>
        `);
        continue;
      }

      const p1 = positions.get(e.from);
      const b1 = boxes.get(e.from);
      const p2 = positions.get(e.to);
      const b2 = boxes.get(e.to);
      if (!p1 || !b1 || !p2 || !b2) continue;

      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const sx = p1.x;
      const sy = e.type === 'movement' || e.type === 'binding' ? p1.y + b1.h / 2 : p1.y;
      const ex = p2.x;
      const ey = e.type === 'movement' || e.type === 'binding' ? p2.y + b2.h / 2 : p2.y;

      const bend = e.type === 'movement' ? 58 : e.type === 'slash-percolation' ? -48 : e.type === 'lambda-bind' ? -42 : 34;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const cx = (sx + ex) / 2 + nx * bend;
      const cy = (sy + ey) / 2 + ny * bend;

      const lx = (sx + 2 * cx + ex) / 4;
      const ly = (sy + 2 * cy + ey) / 4 - 4;
      const edgeTag = e.coIndex ? ` [${e.coIndex}]` : '';

      specialEdgesSvg.push(`
        <g class="vs-edge" data-eid="${escXml(e.id)}" data-tag="${escXml(e.coIndex || '')}" style="cursor:pointer;">
          <path d="M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}" fill="none" stroke="${col}" stroke-width="${isSelEdge || isTagHl ? 2.8 : 1.9}" ${dash} marker-end="${e.type === 'binding' ? '' : marker}" />
          ${
            e.label || edgeTag
              ? `<text x="${lx}" y="${ly}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${col}">${escXml(`${e.label || e.type}${edgeTag}`)}</text>`
              : ''
          }
        </g>
      `);
    }

    // 3. Nodes
    for (const n of doc.nodes || []) {
      const p = positions.get(n.id);
      const b = boxes.get(n.id);
      if (!p || !b) continue;

      const isSel = state.selectedNodeId === n.id;
      const isPendingSrc = state.pendingEdgeSource?.nodeId === n.id;
      const nodeTags = collectNodeTags(n);
      const isTagMatch = Boolean(hlTag && nodeTags.has(hlTag));

      const left = p.x - b.w / 2;
      const top = p.y - b.h / 2;
      const bot = p.y + b.h / 2;

      const strokeCol = isPendingSrc
        ? '#d97706'
        : isTagMatch
        ? '#f59e0b'
        : isSel
        ? '#2563eb'
        : formalism === 'rrg' && n.rrg?.projection === 'operator'
        ? '#0284c7'
        : '#0f172a';
      const fillCol = isTagMatch
        ? '#fef3c7'
        : isSel
        ? '#eff6ff'
        : formalism === 'rrg' && n.rrg?.projection === 'operator'
        ? '#f0f9ff'
        : formalism === 'cxg'
        ? '#faf5ff'
        : '#ffffff';

      let innerSvg = '';

      if (formalism === 'pregroup') {
        const atoms = b.atoms || [];
        const totalAtomW = (atoms.length - 1) * b.atomSpacing;
        const startX = p.x - totalAtomW / 2;
        innerSvg += `<text x="${p.x}" y="${top + 18}" text-anchor="middle" font-size="13" font-style="italic" font-weight="700" fill="#0f172a">${escXml(n.word || n.label)}</text>`;
        atoms.forEach((pt, idx) => {
          const ax = startX + idx * b.atomSpacing;
          const ay = p.y + 10;
          const { base, sup } = formatPregroupAtom(pt);
          const isSrcAtom = isPendingSrc && state.pendingEdgeSource?.atomIdx === idx;
          innerSvg += `
            <g class="vs-pg-atom" data-nid="${escXml(n.id)}" data-aidx="${idx}" style="cursor:pointer;">
              <rect x="${ax - 17}" y="${ay - 12}" width="34" height="24" rx="4" fill="${isSrcAtom ? '#fef3c7' : '#f1f5f9'}" stroke="${isSrcAtom ? '#d97706' : '#94a3b8'}" stroke-width="${isSrcAtom ? 2 : 1}" />
              <text x="${ax}" y="${ay + 4}" text-anchor="middle" font-size="12.5" font-family="Georgia,serif" font-weight="700" fill="#1e3a8a">${escXml(base)}<tspan baseline-shift="super" font-size="9">${escXml(sup)}</tspan></text>
            </g>
          `;
        });
      } else if (formalism === 'cxg') {
        const formPole = n.cxgSpec?.formPole || n.label;
        const meanPole = n.cxgSpec?.meaningPole || '';
        const pragPole = n.cxgSpec?.pragmaticsPole || '';
        let yC = top + 18;
        innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="12" font-weight="700" fill="#5b21b6">${escXml(n.label)}${n.cxgSpec?.coIndex ? ` [${escXml(n.cxgSpec.coIndex)}]` : ''}</text>`;
        yC += 16;
        innerSvg += `<line x1="${left + 8}" y1="${yC - 11}" x2="${left + b.w - 8}" y2="${yC - 11}" stroke="#ddd6fe" />`;
        innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="11" font-family="Consolas,monospace" fill="#0f172a">FORM: ${escXml(formPole)}</text>`;
        if (meanPole) {
          yC += 16;
          innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="11" font-family="Consolas,monospace" fill="#047857">↔ SEM: ${escXml(meanPole)}</text>`;
        }
        if (pragPole) {
          yC += 15;
          innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="10.5" font-style="italic" fill="#0369a1">PRAG: ${escXml(pragPole)}</text>`;
        }
        if (n.word) {
          yC += 16;
          innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="12" font-style="italic" fill="#0f172a">"${escXml(n.word)}"</text>`;
        }
      } else if (formalism === 'ccg' || formalism === 'montague') {
        const mainText = formalism === 'ccg' ? (n.ccgCat || n.label) : `${n.label}${n.montagueSpec?.semType ? ` : ${n.montagueSpec.semType}` : ''}`;
        let yC = top + 19;
        if (n.word) {
          innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="12.5" font-style="italic" fill="#0f172a">${escXml(n.word)}</text>`;
          yC += 18;
        }
        innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="12" font-family="Consolas,monospace" font-weight="700" fill="#1d4ed8">${escXml(mainText)}${n.index ? `_${escXml(n.index)}` : ''}</text>`;
        if (n.montagueSpec?.lambdaExpr) {
          yC += 16;
          innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="10.8" font-family="Consolas,monospace" fill="#6d28d9">${escXml(n.montagueSpec.lambdaExpr)}</text>`;
        }
      } else {
        // HPSG / MP / RRG
        let yC = top + 18;
        const strike = n.isCopy ? 'text-decoration="line-through"' : '';
        innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a" ${strike}>${escXml(n.label)}${n.index ? `_${escXml(n.index)}` : ''}</text>`;
        yC += 14;

        if (b.featLine) {
          innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="10.2" font-family="Consolas,monospace" fill="#b45309">${escXml(b.featLine)}</text>`;
          yC += 14;
        }
        if (b.rrgLine) {
          innerSvg += `<text x="${p.x}" y="${yC}" text-anchor="middle" font-size="10" font-weight="700" fill="#0369a1">${escXml(b.rrgLine)}</text>`;
          yC += 14;
        }

        if (b.avmLines?.length) {
          const lx = left + 10;
          const rx = left + b.w - 10;
          const avmTop = yC - 5;
          const avmBot = bot - 6;
          innerSvg += `<path d="M ${lx + 4} ${avmTop} L ${lx} ${avmTop} L ${lx} ${avmBot} L ${lx + 4} ${avmBot}" fill="none" stroke="#0f172a" stroke-width="1.3" />`;
          innerSvg += `<path d="M ${rx - 4} ${avmTop} L ${rx} ${avmTop} L ${rx} ${avmBot} L ${rx - 4} ${avmBot}" fill="none" stroke="#0f172a" stroke-width="1.3" />`;

          b.avmLines.forEach((ln, idx) => {
            const ly = avmTop + 12 + idx * 14.2;
            const lineTag = ln.tags?.[0] || '';
            const lineHl = Boolean(hlTag && ln.tags?.includes(hlTag));
            if (lineHl) {
              innerSvg += `<rect x="${lx + 3}" y="${ly - 10}" width="${rx - lx - 6}" height="13" rx="2" fill="#fde68a" />`;
            }
            innerSvg += `<text class="${lineTag ? 'vs-reentrancy' : ''}" data-tag="${escXml(lineTag)}" x="${lx + 7}" y="${ly}" font-size="10.5" font-family="Consolas,monospace" font-style="${ln.kind === 'header' ? 'italic' : 'normal'}" font-weight="${ln.kind === 'header' || lineHl ? '700' : '400'}" fill="${lineHl ? '#92400e' : ln.kind === 'header' ? '#1e3a8a' : '#0f172a'}" style="${lineTag ? 'cursor:pointer;' : ''}">${escXml(ln.text)}</text>`;
          });
        }

        if (n.rule && state.viewOpts.showRules) {
          innerSvg += `<text x="${left + b.w + 6}" y="${top + 14}" font-size="10" font-weight="700" fill="#047857">[${escXml(n.rule)}]</text>`;
        }

        if (n.word) {
          if (n.triangle) {
            innerSvg += `
              <polygon points="${p.x},${bot + 2} ${p.x - 36},${bot + 28} ${p.x + 36},${bot + 28}" fill="#f1f5f9" stroke="#475569" stroke-width="1.2" />
              <text x="${p.x}" y="${bot + 44}" text-anchor="middle" font-size="13" font-style="italic" fill="#0f172a">${escXml(n.word)}</text>
            `;
          } else {
            innerSvg += `
              <line x1="${p.x}" y1="${bot}" x2="${p.x}" y2="${bot + 20}" stroke="#64748b" stroke-dasharray="3,2" />
              <text x="${p.x}" y="${bot + 36}" text-anchor="middle" font-size="13" font-style="italic" fill="#0f172a" ${strike}>${escXml(n.word)}</text>
            `;
          }
        }
      }

      // Fusional morphology badge below terminal
      if (state.viewOpts.showFusional && n.fusionalMorphology?.gloss) {
        const fm = n.fusionalMorphology;
        const fy = formalism === 'pregroup' || formalism === 'ccg' || formalism === 'montague' || formalism === 'cxg'
          ? bot + 14
          : bot + (n.word ? 52 : 16);
        const morphLine = (fm.morphemes || []).join('-') || fm.surface;
        innerSvg += `
          <text x="${p.x}" y="${fy}" text-anchor="middle" font-size="9.8" font-family="Consolas,monospace" fill="#0f766e">${escXml(morphLine)} → ${escXml(fm.gloss)}</text>
          ${fm.stemName ? `<text x="${p.x}" y="${fy + 12}" text-anchor="middle" font-size="9" font-weight="700" fill="#0369a1">[STEM: ${escXml(fm.stemName)}]</text>` : ''}
        `;
      }

      // Re-entrancy / co-index interactive badge on top-right of node
      const firstTag = n.index || n.avm?.tag || n.cxgSpec?.coIndex || '';
      const tagPill = firstTag
        ? `<g class="vs-reentrancy" data-tag="${escXml(firstTag)}" style="cursor:pointer;">
             <rect x="${left + b.w - 22}" y="${top - 9}" width="22" height="16" rx="8" fill="${hlTag === firstTag ? '#f59e0b' : '#e0e7ff'}" stroke="#4f46e5" stroke-width="1" />
             <text x="${left + b.w - 11}" y="${top + 2}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${hlTag === firstTag ? '#ffffff' : '#312e81'}">${escXml(firstTag)}</text>
           </g>`
        : '';

      nodesSvg.push(`
        <g class="vs-node" data-nid="${escXml(n.id)}" style="cursor:${state.tool === 'select' ? 'grab' : 'crosshair'};">
          <rect x="${left}" y="${top}" width="${b.w}" height="${b.h}" rx="6" fill="${fillCol}" stroke="${strokeCol}" stroke-width="${isSel || isPendingSrc || isTagMatch ? 2.4 : 1.4}" />
          ${innerSvg}
          ${tagPill}
        </g>
      `);
    }

    const tx = state.panX || 0;
    const ty = state.panY || 0;
    const sc = state.zoom || 1;

    return `
      <svg class="vs-svg-root" width="100%" height="100%" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg"
           style="display:block;width:100%;height:100%;background:#ffffff;user-select:none;touch-action:none;">
        ${defs}
        <g class="vs-viewport" transform="translate(${tx}, ${ty}) scale(${sc})">
          <g class="vs-dom-layer">${domEdgesSvg.join('\n')}</g>
          <g class="vs-special-layer">${specialEdgesSvg.join('\n')}</g>
          <g class="vs-node-layer">${nodesSvg.join('\n')}</g>
        </g>
      </svg>
    `;
  }

  // ==================== GRAPH MUTATION ACTIONS ====================

  function addDaughterNode(doc, parentId) {
    const S = schema();
    if (!S || !parentId) return null;
    const f = doc.formalism || 'hpsg';
    const child = S.createNode({
      label: f === 'ccg' ? 'NP' : f === 'rrg' ? 'RP' : f === 'cxg' ? 'Slot' : 'XP',
      word: 'item',
      ccgCat: f === 'ccg' ? 'NP' : '',
      avm: f === 'hpsg' ? S.createAvm('synsem', [{ attr: 'HEAD', valType: 'atom', value: 'noun' }]) : null,
      rrg: f === 'rrg' ? { layer: 'CORE', nodeType: 'RP', macrorole: 'ARG', projection: 'constituent' } : null,
      montagueSpec: f === 'montague' ? S.createMontagueSpec({ semType: 'e', lambdaExpr: 'x', compRule: 'Lex' }) : null,
      pregroupTypes: f === 'pregroup' ? [S.createPregroupAtom('n', [])] : [],
      cxgSpec: f === 'cxg' ? { formPole: 'NP', meaningPole: 'Role', pragmaticsPole: '', coIndex: '' } : null
    });
    doc.nodes.push(child);
    if (f !== 'pregroup') {
      doc.edges.push(S.createEdge({ type: 'dominance', from: parentId, to: child.id }));
    }
    doc.updatedAt = new Date().toISOString();
    return child;
  }

  function wrapInMotherNode(doc, targetId) {
    const S = schema();
    if (!S || !targetId) return null;
    const target = (doc.nodes || []).find((n) => n.id === targetId);
    if (!target) return null;

    const mother = S.createNode({
      label: doc.formalism === 'rrg' ? 'CORE' : doc.formalism === 'ccg' ? (target.ccgCat || 'S') : 'XP',
      ccgCat: target.ccgCat || '',
      avm: target.avm ? S.deepClone(target.avm) : null,
      rrg: target.rrg ? { ...target.rrg } : null,
      montagueSpec: target.montagueSpec ? { ...target.montagueSpec } : null
    });

    const parentEdge = (doc.edges || []).find((e) => e.type === 'dominance' && e.to === targetId);
    if (parentEdge) {
      parentEdge.to = mother.id;
    } else if (doc.rootId === targetId) {
      doc.rootId = mother.id;
    }
    doc.nodes.push(mother);
    doc.edges.push(S.createEdge({ type: 'dominance', from: mother.id, to: targetId }));
    doc.updatedAt = new Date().toISOString();
    return mother;
  }

  // ==================== MOUNTABLE HYBRID CANVAS CONTROLLER ====================

  function mount(container, opts = {}) {
    if (!container) return null;

    const state = {
      doc: opts.doc || schema()?.getPreset('hpsg') || { formalism: 'hpsg', nodes: [], edges: [] },
      selectedNodeId: opts.selectedNodeId || opts.doc?.rootId || opts.doc?.nodes?.[0]?.id || null,
      selectedEdgeId: null,
      tool: 'select', // 'select' | 'add-movement' | 'add-agree' | 'add-binding' | 'add-slash' | 'add-operator' | 'add-cup' | 'add-lambda'
      pendingEdgeSource: null, // { nodeId, atomIdx }
      highlightedTag: '',
      zoom: 1,
      panX: 0,
      panY: 0,
      viewOpts: {
        showAvms: true,
        showRules: true,
        showFusional: true,
        ...(opts.viewOpts || {})
      },
      lastLayout: null
    };

    const callbacks = {
      onSelectNode: opts.onSelectNode || null,
      onSelectEdge: opts.onSelectEdge || null,
      onDocChange: opts.onDocChange || null,
      onTagHighlight: opts.onTagHighlight || null
    };

    let dragMode = null; // 'pan' | 'node'
    let dragNodeId = null;
    let dragStartClient = { x: 0, y: 0 };
    let dragStartVal = { x: 0, y: 0 };
    let didMove = false;

    function buildToolbarHtml() {
      const f = state.doc?.formalism || 'hpsg';
      const btn = (id, label, active = false, title = '') =>
        `<button type="button" class="btn ${active ? '' : 'ghost'} vs-tb-btn" data-act="${id}" title="${escXml(title)}" style="padding:3px 7px;font-size:11px;">${label}</button>`;

      const edgeTools = [
        btn('tool:select', '🖱️ Select/Drag', state.tool === 'select', 'Select or drag nodes'),
        f !== 'pregroup' ? btn('add-daughter', '+ Daughter', false, 'Add child to selected node') : btn('add-daughter', '+ Word', false, 'Append word to Pregroup string'),
        f !== 'pregroup' ? btn('wrap-mother', '+ Mother', false, 'Wrap selected node in mother projection') : '',
        f === 'mp' || f === 'montague' ? btn('tool:add-movement', '↷ Move', state.tool === 'add-movement', 'Click source then target for movement arc') : '',
        f === 'mp' ? btn('tool:add-agree', '⋯ Agree', state.tool === 'add-agree', 'Click probe then goal') : '',
        f === 'mp' || f === 'hpsg' || f === 'cxg' ? btn('tool:add-binding', '⟲ Bind', state.tool === 'add-binding', 'Add binding co-index link') : '',
        f === 'hpsg' ? btn('tool:add-slash', '⚡ SLASH', state.tool === 'add-slash', 'Add SLASH filler-gap percolation') : '',
        f === 'rrg' ? btn('tool:add-operator', '⬇ Op-Link', state.tool === 'add-operator', 'Link Operator to Constituent layer') : '',
        f === 'pregroup' ? btn('tool:add-cup', '◡ Cup', state.tool === 'add-cup', 'Click two adjacent/compatible atoms to draw contraction cup') : '',
        f === 'montague' ? btn('tool:add-lambda', 'λ-Bind', state.tool === 'add-lambda', 'Link λ-binder to variable trace') : ''
      ].filter(Boolean);

      return `
        <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap;padding:6px 8px;background:var(--table-bg, #f1f5f9);border-bottom:1px solid var(--card-border, #cbd5e1);">
          <div class="row" style="gap:4px;flex-wrap:wrap;">
            ${edgeTools.join('')}
          </div>
          <div class="row" style="gap:4px;flex-wrap:wrap;align-items:center;">
            <label style="font-size:11px;display:inline-flex;align-items:center;gap:3px;"><input type="checkbox" class="vs-opt-avm" ${state.viewOpts.showAvms ? 'checked' : ''} /> AVMs</label>
            <label style="font-size:11px;display:inline-flex;align-items:center;gap:3px;"><input type="checkbox" class="vs-opt-fus" ${state.viewOpts.showFusional ? 'checked' : ''} /> Fusional</label>
            ${btn('auto-layout', '⟳ Auto-Layout', false, 'Reset manual node positions')}
            ${btn('zoom-out', '−', false, 'Zoom out')}
            <span class="mono" style="font-size:11px;min-width:36px;text-align:center;">${Math.round(state.zoom * 100)}%</span>
            ${btn('zoom-in', '+', false, 'Zoom in')}
            ${btn('zoom-reset', 'Fit', false, 'Reset pan & zoom')}
          </div>
        </div>
        ${
          state.tool !== 'select'
            ? `<div style="padding:4px 10px;background:#fef3c7;color:#92400e;font-size:11px;border-bottom:1px solid #fcd34d;">
                 <strong>Edge Mode (${escXml(TOOL_TO_EDGE[state.tool] || state.tool)}):</strong>
                 ${
                   state.pendingEdgeSource
                     ? `Source selected (<code>${escXml(state.pendingEdgeSource.nodeId)}</code>). Click target ${state.tool === 'add-cup' ? 'Pregroup atom' : 'node'} to complete edge, or click Select/Drag to cancel.`
                     : `Click source ${state.tool === 'add-cup' ? 'Pregroup atom' : 'node'} to begin.`
                 }
               </div>`
            : ''
        }
      `;
    }

    function render() {
      state.lastLayout = computeLayout(state.doc, state.viewOpts);
      container.innerHTML = `
        <div class="vs-canvas-shell" style="display:flex;flex-direction:column;height:100%;min-height:360px;border:1px solid var(--card-border, #cbd5e1);border-radius:8px;overflow:hidden;background:var(--card-bg, #ffffff);">
          ${buildToolbarHtml()}
          <div class="vs-svg-stage" style="flex:1;position:relative;overflow:hidden;background:#ffffff;min-height:300px;">
            ${renderSvg(state.doc, state.lastLayout, state)}
          </div>
        </div>
      `;
      wireEvents();
    }

    function wireEvents() {
      // Toolbar buttons
      container.querySelectorAll('.vs-tb-btn').forEach((b) => {
        b.onclick = () => {
          const act = b.dataset.act;
          if (act.startsWith('tool:')) {
            state.tool = act.slice(5);
            state.pendingEdgeSource = null;
            render();
          } else if (act === 'add-daughter') {
            const parentId = state.selectedNodeId || state.doc.rootId || state.doc.nodes[0]?.id;
            const added = addDaughterNode(state.doc, parentId);
            if (added) {
              state.selectedNodeId = added.id;
              callbacks.onDocChange?.(state.doc, 'add-daughter');
              callbacks.onSelectNode?.(added.id, added);
              render();
            }
          } else if (act === 'wrap-mother') {
            const targetId = state.selectedNodeId || state.doc.rootId;
            const added = wrapInMotherNode(state.doc, targetId);
            if (added) {
              state.selectedNodeId = added.id;
              callbacks.onDocChange?.(state.doc, 'wrap-mother');
              callbacks.onSelectNode?.(added.id, added);
              render();
            }
          } else if (act === 'auto-layout') {
            for (const n of state.doc.nodes || []) n.pos = null;
            state.panX = 0;
            state.panY = 0;
            state.zoom = 1;
            callbacks.onDocChange?.(state.doc, 'auto-layout');
            render();
          } else if (act === 'zoom-in') {
            state.zoom = Math.min(2.5, Number((state.zoom + 0.15).toFixed(2)));
            render();
          } else if (act === 'zoom-out') {
            state.zoom = Math.max(0.35, Number((state.zoom - 0.15).toFixed(2)));
            render();
          } else if (act === 'zoom-reset') {
            state.zoom = 1;
            state.panX = 0;
            state.panY = 0;
            render();
          }
        };
      });

      const avmChk = container.querySelector('.vs-opt-avm');
      if (avmChk) {
        avmChk.onchange = () => {
          state.viewOpts.showAvms = avmChk.checked;
          render();
        };
      }
      const fusChk = container.querySelector('.vs-opt-fus');
      if (fusChk) {
        fusChk.onchange = () => {
          state.viewOpts.showFusional = fusChk.checked;
          render();
        };
      }

      const svg = container.querySelector('.vs-svg-root');
      if (!svg) return;

      // Wheel zoom
      svg.onwheel = (ev) => {
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.09 : 0.92;
        state.zoom = Math.max(0.35, Math.min(2.5, Number((state.zoom * factor).toFixed(3))));
        const vp = svg.querySelector('.vs-viewport');
        if (vp) vp.setAttribute('transform', `translate(${state.panX}, ${state.panY}) scale(${state.zoom})`);
        const pct = container.querySelector('.vs-canvas-shell .mono');
        if (pct) pct.textContent = `${Math.round(state.zoom * 100)}%`;
      };

      // Live re-entrancy tag hover / click
      svg.querySelectorAll('.vs-reentrancy').forEach((el) => {
        el.onmouseenter = () => {
          const t = el.dataset.tag || '';
          if (t && state.highlightedTag !== t) {
            state.highlightedTag = t;
            callbacks.onTagHighlight?.(t);
            render();
          }
        };
        el.onclick = (ev) => {
          ev.stopPropagation();
          const t = el.dataset.tag || '';
          state.highlightedTag = state.highlightedTag === t ? '' : t;
          callbacks.onTagHighlight?.(state.highlightedTag);
          render();
        };
      });

      // Pregroup atom click for cup creation
      svg.querySelectorAll('.vs-pg-atom').forEach((el) => {
        el.onclick = (ev) => {
          if (state.tool !== 'add-cup') return;
          ev.stopPropagation();
          const nid = el.dataset.nid;
          const aidx = Number(el.dataset.aidx);
          handleEdgeEndpointClick(nid, aidx);
        };
      });

      // Edge selection
      svg.querySelectorAll('.vs-edge').forEach((el) => {
        el.onclick = (ev) => {
          ev.stopPropagation();
          const eid = el.dataset.eid;
          state.selectedEdgeId = eid;
          const edge = (state.doc.edges || []).find((x) => x.id === eid) || null;
          callbacks.onSelectEdge?.(eid, edge);
          render();
        };
      });

      // Node drag & click
      svg.querySelectorAll('.vs-node').forEach((el) => {
        el.onmousedown = (ev) => {
          if (ev.button !== 0) return;
          ev.stopPropagation();
          const nid = el.dataset.nid;
          if (state.tool !== 'select') {
            handleEdgeEndpointClick(nid, null);
            return;
          }
          dragMode = 'node';
          dragNodeId = nid;
          didMove = false;
          dragStartClient = { x: ev.clientX, y: ev.clientY };
          const curPos = state.lastLayout?.positions?.get(nid) || { x: 100, y: 100 };
          dragStartVal = { x: curPos.x, y: curPos.y };
        };
      });

      // Background pan
      svg.onmousedown = (ev) => {
        if (ev.button !== 0) return;
        dragMode = 'pan';
        didMove = false;
        dragStartClient = { x: ev.clientX, y: ev.clientY };
        dragStartVal = { x: state.panX, y: state.panY };
      };

      const onWindowMove = (ev) => {
        if (!dragMode) return;
        const dx = ev.clientX - dragStartClient.x;
        const dy = ev.clientY - dragStartClient.y;
        if (Math.hypot(dx, dy) > 3) didMove = true;
        if (!didMove) return;

        if (dragMode === 'pan') {
          state.panX = dragStartVal.x + dx;
          state.panY = dragStartVal.y + dy;
          const vp = container.querySelector('.vs-viewport');
          if (vp) vp.setAttribute('transform', `translate(${state.panX}, ${state.panY}) scale(${state.zoom})`);
        } else if (dragMode === 'node' && dragNodeId) {
          const node = (state.doc.nodes || []).find((n) => n.id === dragNodeId);
          if (node) {
            node.pos = {
              x: Math.round(dragStartVal.x + dx / state.zoom),
              y: Math.round(dragStartVal.y + dy / state.zoom)
            };
            render();
          }
        }
      };

      const onWindowUp = () => {
        if (!dragMode) return;
        const finishedMode = dragMode;
        const finishedNodeId = dragNodeId;
        dragMode = null;
        dragNodeId = null;

        if (finishedMode === 'node' && finishedNodeId) {
          if (didMove) {
            state.doc.updatedAt = new Date().toISOString();
            callbacks.onDocChange?.(state.doc, 'drag-node');
          } else {
            state.selectedNodeId = finishedNodeId;
            state.selectedEdgeId = null;
            const node = (state.doc.nodes || []).find((n) => n.id === finishedNodeId) || null;
            callbacks.onSelectNode?.(finishedNodeId, node);
            render();
          }
        } else if (finishedMode === 'pan' && !didMove && state.highlightedTag) {
          state.highlightedTag = '';
          callbacks.onTagHighlight?.('');
          render();
        }
      };

      window.removeEventListener('mousemove', controller._onMove);
      window.removeEventListener('mouseup', controller._onUp);
      controller._onMove = onWindowMove;
      controller._onUp = onWindowUp;
      window.addEventListener('mousemove', onWindowMove);
      window.addEventListener('mouseup', onWindowUp);
    }

    function handleEdgeEndpointClick(nodeId, atomIdx) {
      const S = schema();
      const edgeType = TOOL_TO_EDGE[state.tool];
      if (!edgeType || !S) return;

      if (!state.pendingEdgeSource) {
        state.pendingEdgeSource = { nodeId, atomIdx };
        render();
        return;
      }

      const src = state.pendingEdgeSource;
      if (src.nodeId === nodeId && src.atomIdx === atomIdx) {
        state.pendingEdgeSource = null;
        render();
        return;
      }

      const edge = S.createEdge({
        type: edgeType,
        from: src.nodeId,
        to: nodeId,
        fromAtomIdx: src.atomIdx,
        toAtomIdx: atomIdx,
        label: edgeType === 'pregroup-cup' ? '→1' : edgeType === 'movement' ? 'Move' : edgeType
      });
      state.doc.edges.push(edge);
      state.doc.updatedAt = new Date().toISOString();
      state.pendingEdgeSource = null;
      state.selectedEdgeId = edge.id;
      callbacks.onDocChange?.(state.doc, 'add-edge');
      callbacks.onSelectEdge?.(edge.id, edge);
      render();
    }

    const controller = {
      _onMove: null,
      _onUp: null,
      render,
      setDoc(nextDoc, selectedNodeId = null) {
        state.doc = nextDoc;
        state.selectedNodeId = selectedNodeId || nextDoc?.rootId || nextDoc?.nodes?.[0]?.id || null;
        state.selectedEdgeId = null;
        state.pendingEdgeSource = null;
        render();
      },
      setSelectedNode(nodeId) {
        state.selectedNodeId = nodeId;
        render();
      },
      setHighlightedTag(tag) {
        state.highlightedTag = String(tag || '');
        render();
      },
      setTool(toolName) {
        state.tool = toolName || 'select';
        state.pendingEdgeSource = null;
        render();
      },
      autoLayout() {
        for (const n of state.doc.nodes || []) n.pos = null;
        state.zoom = 1;
        state.panX = 0;
        state.panY = 0;
        render();
      },
      getSvgMarkup() {
        const layout = computeLayout(state.doc, state.viewOpts);
        return renderSvg(state.doc, layout, { ...state, zoom: 1, panX: 0, panY: 0, selectedNodeId: null, selectedEdgeId: null });
      },
      destroy() {
        if (controller._onMove) window.removeEventListener('mousemove', controller._onMove);
        if (controller._onUp) window.removeEventListener('mouseup', controller._onUp);
        instances.delete(container);
      }
    };

    const prev = instances.get(container);
    if (prev) prev.destroy();
    instances.set(container, controller);

    render();
    return controller;
  }

  return {
    EDGE_COLORS,
    mount,
    computeLayout,
    renderSvg,
    addDaughterNode,
    wrapInMotherNode
  };
})();