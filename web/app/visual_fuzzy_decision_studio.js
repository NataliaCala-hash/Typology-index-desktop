// web/app/visual_fuzzy_decision_studio.js
// Visual Probability Decision Tree Creator with a Fuzzy Logic Reasoner
// Supports importing decision values from Studio spreadsheets and Python statistical model outputs.
window.VisualFuzzyDecisionStudio = (() => {
  let uid = 1;
  const nextId = (prefix = 'dt') => `${prefix}-${Date.now()}-${uid++}`;

  function createDefaultTree() {
    return {
      title: 'Fuzzy-Probabilistic Decision Model',
      fuzzyVariable: {
        name: 'evidence_strength',
        crispValue: 0.72,
        min: 0,
        max: 1,
        sets: [
          { id: 's-low', label: 'Low', a: 0.0, b: 0.0, c: 0.35, d: 0.5 },
          { id: 's-med', label: 'Medium', a: 0.25, b: 0.5, c: 0.5, d: 0.75 },
          { id: 's-high', label: 'High', a: 0.5, b: 0.7, c: 1.0, d: 1.0 }
        ],
        rules: [
          { id: 'r-1', condition: 'High', op: 'AND', probWeight: 0.85, conclusion: 'Accept / High Confidence', defuzzValue: 0.9 },
          { id: 'r-2', condition: 'Medium', op: 'AND', probWeight: 0.55, conclusion: 'Review / Moderate Evidence', defuzzValue: 0.5 },
          { id: 'r-3', condition: 'Low', op: 'AND', probWeight: 0.2, conclusion: 'Reject / Insufficient Evidence', defuzzValue: 0.15 }
        ]
      },
      rootId: 'node-root',
      selectedNodeId: 'node-root',
      nodes: {
        'node-root': {
          id: 'node-root',
          kind: 'decision', // 'decision' | 'chance' | 'leaf'
          label: 'Model Selection Decision',
          criterion: 'Fuzzy + Expected Utility',
          payoff: 0,
          fuzzyTruth: 0,
          expectedValue: 0,
          children: ['node-ch-1', 'node-ch-2']
        },
        'node-ch-1': {
          id: 'node-ch-1',
          kind: 'chance',
          label: 'High-Evidence Hypothesis',
          probability: 0.65,
          fuzzySetRef: 'High',
          payoff: 0,
          fuzzyTruth: 0,
          expectedValue: 0,
          children: ['node-lf-1', 'node-lf-2']
        },
        'node-ch-2': {
          id: 'node-ch-2',
          kind: 'chance',
          label: 'Baseline / Null Hypothesis',
          probability: 0.35,
          fuzzySetRef: 'Low',
          payoff: 0,
          fuzzyTruth: 0,
          expectedValue: 0,
          children: ['node-lf-3']
        },
        'node-lf-1': {
          id: 'node-lf-1',
          kind: 'leaf',
          label: 'Confirm Target Pattern',
          probability: 0.8,
          fuzzySetRef: 'High',
          payoff: 1.0,
          fuzzyTruth: 0,
          expectedValue: 0,
          children: []
        },
        'node-lf-2': {
          id: 'node-lf-2',
          kind: 'leaf',
          label: 'False Positive Risk',
          probability: 0.2,
          fuzzySetRef: 'Medium',
          payoff: -0.4,
          fuzzyTruth: 0,
          expectedValue: 0,
          children: []
        },
        'node-lf-3': {
          id: 'node-lf-3',
          kind: 'leaf',
          label: 'Retain Null / Collect More Data',
          probability: 1.0,
          fuzzySetRef: 'Low',
          payoff: 0.25,
          fuzzyTruth: 0,
          expectedValue: 0,
          children: []
        }
      }
    };
  }

  // ==================== FUZZY LOGIC ENGINE ====================
  function trapezoidalMembership(x, s) {
    const val = Number(x);
    const a = Number(s.a ?? 0);
    const b = Number(s.b ?? a);
    const c = Number(s.c ?? b);
    const d = Number(s.d ?? c);
    if (!Number.isFinite(val)) return 0;
    if (val <= a || val >= d) return 0;
    if (val >= b && val <= c) return 1;
    if (val < b && b > a) return (val - a) / (b - a);
    if (val > c && d > c) return (d - val) / (d - c);
    return 0;
  }

  function evaluateFuzzyReasoner(tree) {
    const fv = tree.fuzzyVariable || {};
    const crisp = Number(fv.crispValue ?? 0.5);
    const sets = fv.sets || [];
    const rules = fv.rules || [];

    const memberships = {};
    for (const s of sets) {
      memberships[s.label] = Number(trapezoidalMembership(crisp, s).toFixed(4));
    }

    let weightedSum = 0;
    let firingSum = 0;
    const firedRules = rules.map((r) => {
      const mu = memberships[r.condition] ?? 0;
      const weight = Number(r.probWeight ?? 1);
      const firingStrength =
        r.op === 'OR'
          ? Math.max(mu, weight)
          : Math.min(mu, weight);
      const defuzzVal = Number(r.defuzzValue ?? 0.5);
      weightedSum += firingStrength * defuzzVal;
      firingSum += firingStrength;
      return {
        ...r,
        membership: mu,
        firingStrength: Number(firingStrength.toFixed(4))
      };
    });

    const defuzzifiedScore = firingSum > 0 ? Number((weightedSum / firingSum).toFixed(4)) : crisp;

    // Propagate fuzzy truth & expected values bottom-up across the decision tree
    const evalNode = (nodeId) => {
      const node = tree.nodes[nodeId];
      if (!node) return { ev: 0, mu: 0 };
      const setMu = node.fuzzySetRef && memberships[node.fuzzySetRef] !== undefined
        ? memberships[node.fuzzySetRef]
        : defuzzifiedScore;

      if (!node.children || !node.children.length) {
        const basePayoff = Number(node.payoff ?? 0);
        const fuzzyAdjustedPayoff = basePayoff * (0.5 + 0.5 * setMu);
        node.fuzzyTruth = Number(setMu.toFixed(4));
        node.expectedValue = Number(fuzzyAdjustedPayoff.toFixed(4));
        return { ev: node.expectedValue, mu: node.fuzzyTruth };
      }

      const childResults = node.children.map((cid) => {
        const chNode = tree.nodes[cid];
        const res = evalNode(cid);
        const p = chNode && chNode.probability !== undefined ? Number(chNode.probability) : 1 / node.children.length;
        return { p, ev: res.ev, mu: res.mu };
      });

      if (node.kind === 'decision') {
        const bestEv = childResults.reduce((m, c) => Math.max(m, c.ev), -Infinity);
        const bestMu = childResults.reduce((m, c) => Math.max(m, c.mu), 0);
        node.expectedValue = Number.isFinite(bestEv) ? Number(bestEv.toFixed(4)) : 0;
        node.fuzzyTruth = Number(bestMu.toFixed(4));
      } else {
        // Chance node: normalize probabilities if they sum > 0, else equal weights
        const pSum = childResults.reduce((acc, c) => acc + c.p, 0);
        const ev = childResults.reduce((acc, c) => {
          const w = pSum > 0 ? c.p / pSum : 1 / childResults.length;
          return acc + w * c.ev;
        }, 0);
        const mu = childResults.reduce((acc, c) => {
          const w = pSum > 0 ? c.p / pSum : 1 / childResults.length;
          return acc + w * c.mu;
        }, 0);
        node.expectedValue = Number(ev.toFixed(4));
        node.fuzzyTruth = Number(mu.toFixed(4));
      }

      return { ev: node.expectedValue, mu: node.fuzzyTruth };
    };

    evalNode(tree.rootId);

    return {
      crispValue: crisp,
      memberships,
      firedRules,
      defuzzifiedScore
    };
  }

  // ==================== SPREADSHEET & PYTHON STAT MODEL IMPORTERS ====================
  function collectAvailableSpreadsheets() {
    const store = window.StudioStore?.get?.() || {};
    const sheets = [];

    if (Array.isArray(store.spreadsheets)) {
      store.spreadsheets.forEach((s, i) => sheets.push({ id: s.id || `root-sh-${i}`, title: s.title || `Sheet ${i + 1}`, rows: s.rows || [] }));
    }
    if (Array.isArray(store.languagePages)) {
      for (const lp of store.languagePages) {
        (lp.spreadsheets || []).forEach((s, i) => {
          sheets.push({
            id: s.id || `${lp.id}-sh-${i}`,
            title: `${lp.languageName || 'Lang'}: ${s.title || `Sheet ${i + 1}`}`,
            rows: s.rows || []
          });
        });
      }
    }
    if (Array.isArray(store.projects)) {
      for (const pr of store.projects) {
        (pr.spreadsheets || []).forEach((s, i) => {
          sheets.push({
            id: s.id || `${pr.id}-sh-${i}`,
            title: `${pr.title || 'Project'}: ${s.title || `Sheet ${i + 1}`}`,
            rows: s.rows || []
          });
        });
      }
    }
    return sheets;
  }

  function extractNumericSeriesFromSheet(sheet) {
    if (!sheet || !Array.isArray(sheet.rows)) return [];
    const nums = [];
    for (const row of sheet.rows) {
      if (!Array.isArray(row)) continue;
      for (const cell of row) {
        const n = Number(String(cell ?? '').trim());
        if (Number.isFinite(n)) nums.push(n);
      }
    }
    return nums;
  }

  function parsePythonStatsOutput(rawText) {
    const txt = String(rawText || '').trim();
    if (!txt) return { values: [], summary: {} };

    const summary = {};
    const values = [];

    // Try JSON first
    try {
      const parsed = JSON.parse(txt);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'number' && Number.isFinite(v)) {
            summary[k] = v;
            values.push(v);
          }
        }
      }
    } catch {
      // Fallback to key=value or key: value lines
      for (const line of txt.split(/\r?\n/)) {
        const m = line.match(/([a-zA-Z0-9_.-]+)\s*[:=]\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/i);
        if (m) {
          const num = Number(m[2]);
          if (Number.isFinite(num)) {
            summary[m[1]] = num;
            values.push(num);
          }
        } else {
          for (const numMatch of line.matchAll(/-?\d+(?:\.\d+)?/g)) {
            const num = Number(numMatch[0]);
            if (Number.isFinite(num)) values.push(num);
          }
        }
      }
    }

    return { values, summary };
  }

  function applyImportedNumbersToTree(tree, numbers, summary = {}) {
    if (!numbers || !numbers.length) return;
    // Map first numeric value (normalized to [0,1] if > 1) into fuzzy crispValue
    const raw0 = numbers[0];
    const normalized = raw0 >= 0 && raw0 <= 1 ? raw0 : Math.max(0, Math.min(1, 1 / (1 + Math.exp(-raw0))));
    tree.fuzzyVariable.crispValue = Number(normalized.toFixed(4));

    // Update child branch probabilities if multiple values are present
    const root = tree.nodes[tree.rootId];
    if (root && Array.isArray(root.children) && root.children.length > 0) {
      const branchNums = root.children.map((_, idx) => {
        const v = numbers[idx + 1] ?? numbers[idx % numbers.length];
        return Math.max(0.01, Math.abs(Number(v) || 0.5));
      });
      const total = branchNums.reduce((a, b) => a + b, 0) || 1;
      root.children.forEach((cid, idx) => {
        if (tree.nodes[cid]) {
          tree.nodes[cid].probability = Number((branchNums[idx] / total).toFixed(4));
        }
      });
    }

    // Update leaf payoffs if additional values or summary metrics exist
    const leafNodes = Object.values(tree.nodes).filter((n) => n.kind === 'leaf');
    leafNodes.forEach((lf, idx) => {
      const candidate = numbers[idx + 2] ?? numbers[idx % numbers.length];
      if (Number.isFinite(candidate)) {
        lf.payoff = Number(candidate.toFixed(4));
      }
    });

    if (summary && Object.keys(summary).length) {
      tree._lastImportedSummary = summary;
    }
  }

  // ==================== SVG TREE LAYOUT & RENDERER ====================
  function computeTreeCoords(tree) {
    const positions = {};
    const levelGapY = 105;
    const nodeW = 168;
    const nodeH = 62;
    let leafSlot = 0;

    const place = (nodeId, depth) => {
      const node = tree.nodes[nodeId];
      if (!node) return 120;
      node._depth = depth;
      const y = 46 + depth * levelGapY;
      if (!node.children || !node.children.length) {
        const x = 32 + leafSlot * (nodeW + 24) + nodeW / 2;
        leafSlot += 1;
        positions[nodeId] = { x, y };
        return x;
      }
      const childXs = node.children.map((cid) => place(cid, depth + 1));
      const x = (childXs[0] + childXs[childXs.length - 1]) / 2;
      positions[nodeId] = { x, y };
      return x;
    };

    place(tree.rootId, 0);

    let maxX = 480;
    let maxY = 260;
    for (const pos of Object.values(positions)) {
      maxX = Math.max(maxX, pos.x + nodeW / 2 + 32);
      maxY = Math.max(maxY, pos.y + nodeH / 2 + 36);
    }

    return { positions, width: Math.ceil(maxX), height: Math.ceil(maxY), nodeW, nodeH };
  }

  function renderTreeSvg(tree) {
    const { positions, width, height, nodeW, nodeH } = computeTreeCoords(tree);
    const edgesSvg = [];
    const nodesSvg = [];

    for (const node of Object.values(tree.nodes)) {
      const p1 = positions[node.id];
      if (!p1) continue;
      for (const cid of node.children || []) {
        const ch = tree.nodes[cid];
        const p2 = positions[cid];
        if (!ch || !p2) continue;
        edgesSvg.push(
          `<line x1="${p1.x}" y1="${p1.y + nodeH / 2}" x2="${p2.x}" y2="${p2.y - nodeH / 2}" stroke="#475569" stroke-width="1.6" />`
        );
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const lbl = ch.kind === 'chance' || ch.kind === 'leaf'
          ? `p=${Number(ch.probability ?? 0).toFixed(2)} [${ch.fuzzySetRef || 'Fuzzy'}]`
          : (ch.criterion || 'Branch');
        edgesSvg.push(
          `<text x="${mx}" y="${my - 4}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0369a1">${lbl}</text>`
        );
      }
    }

    for (const node of Object.values(tree.nodes)) {
      const pos = positions[node.id];
      if (!pos) continue;
      const isSel = node.id === tree.selectedNodeId;
      const fill =
        node.kind === 'decision'
          ? (isSel ? '#dbeafe' : '#eff6ff')
          : node.kind === 'chance'
          ? (isSel ? '#fef3c7' : '#fffbeb')
          : (isSel ? '#dcfce7' : '#f0fdf4');
      const stroke =
        node.kind === 'decision'
          ? '#1d4ed8'
          : node.kind === 'chance'
          ? '#d97706'
          : '#059669';

      nodesSvg.push(`
        <g class="fdt-svg-node" data-nid="${node.id}" style="cursor:pointer;">
          <rect x="${pos.x - nodeW / 2}" y="${pos.y - nodeH / 2}" width="${nodeW}" height="${nodeH}" rx="7"
            fill="${fill}" stroke="${stroke}" stroke-width="${isSel ? '2.5' : '1.5'}" />
          <text x="${pos.x}" y="${pos.y - 11}" text-anchor="middle" font-size="9" font-weight="700" fill="${stroke}">
            ${node.kind.toUpperCase()}
          </text>
          <text x="${pos.x}" y="${pos.y + 3}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">
            ${(node.label || '').slice(0, 22)}
          </text>
          <text x="${pos.x}" y="${pos.y + 18}" text-anchor="middle" font-size="9.5" font-family="Consolas,monospace" fill="#334155">
            EV=${Number(node.expectedValue ?? 0).toFixed(3)} | μ=${Number(node.fuzzyTruth ?? 0).toFixed(2)}
          </text>
        </g>
      `);
    }

    return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block;min-width:100%;background:#ffffff;border:1px solid var(--card-border);border-radius:6px;">
      ${edgesSvg.join('')}
      ${nodesSvg.join('')}
    </svg>`;
  }

  // ==================== MAIN RENDERER ====================
  function render(container, initialModel, onChange) {
    let tree = initialModel && initialModel.nodes ? initialModel : createDefaultTree();
    if (!tree.selectedNodeId || !tree.nodes[tree.selectedNodeId]) {
      tree.selectedNodeId = tree.rootId;
    }

    const sheets = collectAvailableSpreadsheets();
    let selectedSheetId = sheets[0]?.id || '';
    let pyStatsInput = 'p_value: 0.018\neffect_size: 0.68\nposterior_prob: 0.78\nnull_prob: 0.22\npayoff_accept: 1.0\npayoff_risk: -0.35';
    let importNotice = '';

    const notify = () => {
      if (typeof onChange === 'function') onChange(tree, evaluateFuzzyReasoner(tree));
    };

    function draw() {
      const reasonerOut = evaluateFuzzyReasoner(tree);
      const selNode = tree.nodes[tree.selectedNodeId] || tree.nodes[tree.rootId];
      const fv = tree.fuzzyVariable;

      container.innerHTML = `
        <div class="card" style="border-left:4px solid #0ea5e9;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div class="row" style="gap:8px;">
              <h3 style="margin:0;">🌳 Probability Decision Tree &amp; Fuzzy Logic Reasoner</h3>
              <input id="fdt-title" value="${(tree.title || '').replace(/"/g, '&quot;')}" style="width:220px;font-weight:700;" />
            </div>
            <div class="row" style="gap:6px;">
              <button type="button" class="btn" id="fdt-add-chance">+ Chance Node</button>
              <button type="button" class="btn secondary" id="fdt-add-leaf">+ Leaf Outcome</button>
              <button type="button" class="btn danger" id="fdt-del-node">Delete Node</button>
              <button type="button" class="btn ghost" id="fdt-reset">Reset</button>
            </div>
          </div>

          <!-- Data Import Bar: Spreadsheet & Python Statistical Model -->
          <div class="card" style="padding:10px;margin-bottom:10px;background:var(--table-bg);">
            <div class="grid-2" style="gap:10px;align-items:start;">
              <div>
                <strong style="font-size:12px;">📊 Import Values from Spreadsheet</strong>
                <div class="row" style="margin-top:6px;gap:6px;">
                  <select id="fdt-sheet-sel" style="flex:1;">
                    ${
                      sheets.length
                        ? sheets.map((s) => `<option value="${s.id}" ${s.id === selectedSheetId ? 'selected' : ''}>${s.title}</option>`).join('')
                        : '<option value="">No spreadsheets found in store</option>'
                    }
                  </select>
                  <button type="button" class="btn secondary" id="fdt-imp-sheet" style="padding:4px 9px;font-size:11.5px;">Import Spreadsheet</button>
                </div>
              </div>
              <div>
                <strong style="font-size:12px;">🐍 Import Values from Python Statistical Model Output</strong>
                <div class="row" style="margin-top:6px;gap:6px;">
                  <textarea id="fdt-py-stats" class="mono" rows="2" style="flex:1;font-size:11px;">${pyStatsInput}</textarea>
                  <button type="button" class="btn" id="fdt-imp-py" style="padding:4px 9px;font-size:11.5px;">Import Python Stats</button>
                </div>
              </div>
            </div>
            ${importNotice ? `<div style="margin-top:6px;font-size:11.5px;font-weight:700;color:#0369a1;">${importNotice}</div>` : ''}
          </div>

          <div class="grid-2" style="align-items:start;">
            <!-- Left: Decision Tree SVG + Selected Node Inspector -->
            <div>
              <div style="overflow:auto;margin-bottom:10px;">${renderTreeSvg(tree)}</div>

              <div class="card" style="padding:10px;margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>Selected Node: <span class="pill">${selNode?.label || ''}</span> (${selNode?.kind || ''})</strong>
                  <span class="mono" style="font-size:11px;">EV = ${selNode?.expectedValue ?? 0} | μ = ${selNode?.fuzzyTruth ?? 0}</span>
                </div>
                <div class="grid-2" style="gap:8px;">
                  <label style="font-size:11.5px;">Node Label
                    <input id="fdt-n-lbl" value="${(selNode?.label || '').replace(/"/g, '&quot;')}" style="width:100%;" />
                  </label>
                  <label style="font-size:11.5px;">Node Kind
                    <select id="fdt-n-kind" style="width:100%;">
                      <option value="decision" ${selNode?.kind === 'decision' ? 'selected' : ''}>decision</option>
                      <option value="chance" ${selNode?.kind === 'chance' ? 'selected' : ''}>chance</option>
                      <option value="leaf" ${selNode?.kind === 'leaf' ? 'selected' : ''}>leaf</option>
                    </select>
                  </label>
                  <label style="font-size:11.5px;">Branch Probability (0..1)
                    <input id="fdt-n-prob" type="number" step="0.05" min="0" max="1" value="${selNode?.probability ?? 0.5}" style="width:100%;" />
                  </label>
                  <label style="font-size:11.5px;">Leaf Payoff / Utility
                    <input id="fdt-n-payoff" type="number" step="0.05" value="${selNode?.payoff ?? 0}" style="width:100%;" />
                  </label>
                </div>
                <label style="display:block;font-size:11.5px;margin-top:8px;">Fuzzy Set Reference
                  <select id="fdt-n-fset" style="width:100%;">
                    ${(fv.sets || []).map((s) => `<option value="${s.label}" ${selNode?.fuzzySetRef === s.label ? 'selected' : ''}>${s.label} (μ = ${reasonerOut.memberships[s.label] ?? 0})</option>`).join('')}
                  </select>
                </label>
              </div>
            </div>

            <!-- Right: Fuzzy Logic Reasoner Controls & Fired Rules -->
            <div class="card" style="padding:10px;margin-bottom:0;border-left:3px solid #7c3aed;">
              <div class="row" style="justify-content:space-between;margin-bottom:8px;">
                <strong>🔮 Fuzzy Logic Reasoner</strong>
                <span class="pill">Defuzzified Score: ${reasonerOut.defuzzifiedScore}</span>
              </div>

              <div class="grid-2" style="gap:8px;margin-bottom:8px;">
                <label style="font-size:11.5px;">Fuzzy Input Variable
                  <input id="fdt-fv-name" class="mono" value="${(fv.name || '').replace(/"/g, '&quot;')}" style="width:100%;" />
                </label>
                <label style="font-size:11.5px;">Crisp Input Value (${fv.min ?? 0}..${fv.max ?? 1}): <strong>${fv.crispValue}</strong>
                  <input id="fdt-fv-val" type="number" step="0.01" min="${fv.min ?? 0}" max="${fv.max ?? 1}" value="${fv.crispValue}" style="width:100%;" />
                </label>
              </div>

              <div style="margin-bottom:8px;">
                <strong style="font-size:11.5px;">Membership Degrees μ(x)</strong>
                <div class="row" style="margin-top:4px;gap:6px;">
                  ${(fv.sets || []).map((s) => `<span class="pill">${s.label}: ${reasonerOut.memberships[s.label] ?? 0}</span>`).join('')}
                </div>
              </div>

              <div style="margin-bottom:8px;">
                <strong style="font-size:11.5px;">Trapezoidal Fuzzy Sets [a, b, c, d]</strong>
                ${(fv.sets || []).map((s, idx) => `
                  <div class="row" style="margin-top:4px;gap:4px;">
                    <span class="mono" style="width:62px;font-size:11px;font-weight:700;">${s.label}</span>
                    <input class="fdt-s-inp mono" data-i="${idx}" data-k="a" type="number" step="0.05" value="${s.a}" style="width:56px;padding:2px 4px;font-size:11px;" />
                    <input class="fdt-s-inp mono" data-i="${idx}" data-k="b" type="number" step="0.05" value="${s.b}" style="width:56px;padding:2px 4px;font-size:11px;" />
                    <input class="fdt-s-inp mono" data-i="${idx}" data-k="c" type="number" step="0.05" value="${s.c}" style="width:56px;padding:2px 4px;font-size:11px;" />
                    <input class="fdt-s-inp mono" data-i="${idx}" data-k="d" type="number" step="0.05" value="${s.d}" style="width:56px;padding:2px 4px;font-size:11px;" />
                  </div>
                `).join('')}
              </div>

              <div>
                <strong style="font-size:11.5px;">Fuzzy Inference Rules</strong>
                ${(reasonerOut.firedRules || []).map((r) => `
                  <div class="mono" style="margin-top:4px;padding:5px 7px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11px;">
                    IF <strong>${r.condition}</strong> ${r.op} w=${r.probWeight} ⇒ <strong>${r.conclusion}</strong> (fire=${r.firingStrength}, z=${r.defuzzValue})
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      `;

      wireEvents();
    }

    function wireEvents() {
      const selNode = tree.nodes[tree.selectedNodeId] || tree.nodes[tree.rootId];

      container.querySelector('#fdt-title').oninput = (e) => { tree.title = e.target.value; notify(); };

      container.querySelectorAll('.fdt-svg-node').forEach((el) => {
        el.onclick = () => {
          tree.selectedNodeId = el.dataset.nid;
          draw();
        };
      });

      container.querySelector('#fdt-add-chance').onclick = () => {
        const parent = tree.nodes[tree.selectedNodeId] || tree.nodes[tree.rootId];
        if (!parent) return;
        const cid = nextId('ch');
        tree.nodes[cid] = {
          id: cid,
          kind: 'chance',
          label: `Chance ${Object.keys(tree.nodes).length + 1}`,
          probability: 0.5,
          fuzzySetRef: tree.fuzzyVariable.sets[1]?.label || 'Medium',
          payoff: 0,
          fuzzyTruth: 0,
          expectedValue: 0,
          children: []
        };
        parent.children = parent.children || [];
        parent.children.push(cid);
        tree.selectedNodeId = cid;
        draw();
        notify();
      };

      container.querySelector('#fdt-add-leaf').onclick = () => {
        const parent = tree.nodes[tree.selectedNodeId] || tree.nodes[tree.rootId];
        if (!parent) return;
        const lid = nextId('lf');
        tree.nodes[lid] = {
          id: lid,
          kind: 'leaf',
          label: `Outcome ${Object.keys(tree.nodes).length + 1}`,
          probability: 0.5,
          fuzzySetRef: tree.fuzzyVariable.sets[2]?.label || 'High',
          payoff: 0.5,
          fuzzyTruth: 0,
          expectedValue: 0,
          children: []
        };
        parent.children = parent.children || [];
        parent.children.push(lid);
        tree.selectedNodeId = lid;
        draw();
        notify();
      };

      container.querySelector('#fdt-del-node').onclick = () => {
        const targetId = tree.selectedNodeId;
        if (!targetId || targetId === tree.rootId) return;
        for (const n of Object.values(tree.nodes)) {
          if (Array.isArray(n.children)) {
            n.children = n.children.filter((x) => x !== targetId);
          }
        }
        delete tree.nodes[targetId];
        tree.selectedNodeId = tree.rootId;
        draw();
        notify();
      };

      container.querySelector('#fdt-reset').onclick = () => {
        tree = createDefaultTree();
        importNotice = '';
        draw();
        notify();
      };

      // Spreadsheet importer
      container.querySelector('#fdt-sheet-sel').onchange = (e) => { selectedSheetId = e.target.value; };
      container.querySelector('#fdt-imp-sheet').onclick = () => {
        const chosen = sheets.find((s) => s.id === selectedSheetId) || sheets[0];
        const nums = extractNumericSeriesFromSheet(chosen);
        if (!nums.length) {
          importNotice = 'No numeric cells found in the selected spreadsheet.';
        } else {
          applyImportedNumbersToTree(tree, nums);
          importNotice = `Imported ${nums.length} numeric value(s) from "${chosen.title}" (crisp=${tree.fuzzyVariable.crispValue}).`;
        }
        draw();
        notify();
      };

      // Python statistical model importer
      container.querySelector('#fdt-py-stats').oninput = (e) => { pyStatsInput = e.target.value; };
      container.querySelector('#fdt-imp-py').onclick = () => {
        const parsed = parsePythonStatsOutput(pyStatsInput);
        if (!parsed.values.length) {
          importNotice = 'No numeric metrics found in Python statistical output.';
        } else {
          applyImportedNumbersToTree(tree, parsed.values, parsed.summary);
          importNotice = `Imported ${parsed.values.length} Python stat metric(s) into fuzzy & decision tree (crisp=${tree.fuzzyVariable.crispValue}).`;
        }
        draw();
        notify();
      };

      // Node inspector inputs
      if (selNode) {
        container.querySelector('#fdt-n-lbl').oninput = (e) => { selNode.label = e.target.value; draw(); notify(); };
        container.querySelector('#fdt-n-kind').onchange = (e) => { selNode.kind = e.target.value; draw(); notify(); };
        container.querySelector('#fdt-n-prob').oninput = (e) => { selNode.probability = Number(e.target.value) || 0; draw(); notify(); };
        container.querySelector('#fdt-n-payoff').oninput = (e) => { selNode.payoff = Number(e.target.value) || 0; draw(); notify(); };
        container.querySelector('#fdt-n-fset').onchange = (e) => { selNode.fuzzySetRef = e.target.value; draw(); notify(); };
      }

      // Fuzzy variable inputs
      container.querySelector('#fdt-fv-name').oninput = (e) => { tree.fuzzyVariable.name = e.target.value; notify(); };
      container.querySelector('#fdt-fv-val').oninput = (e) => { tree.fuzzyVariable.crispValue = Number(e.target.value) || 0; draw(); notify(); };
      container.querySelectorAll('.fdt-s-inp').forEach((inp) => {
        inp.oninput = () => {
          const s = tree.fuzzyVariable.sets[Number(inp.dataset.i)];
          if (s) {
            s[inp.dataset.k] = Number(inp.value) || 0;
            draw();
            notify();
          }
        };
      });
    }

    draw();
  }

  return {
    render,
    createDefaultTree,
    evaluateFuzzyReasoner,
    parsePythonStatsOutput,
    applyImportedNumbersToTree
  };
})();