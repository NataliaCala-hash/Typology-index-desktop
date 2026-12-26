// web/app/visual_syntax_inspector.js
// Context-Sensitive Property Inspector for the 7-Formalism Visual Syntax Creator:
//   - HPSG: Recursive AVM row/sub-AVM editor, re-entrancy tag picker, PHON/SYNSEM/INFO-STR templates,
//           and HPSG Constraint Metadata (grammar | phonotactics | info-structure)
//   - RRG: Layer / Node / Macrorole / Projection / Operator Scope selector
//   - MP/PSG: Feature-checking ([uF]/[iF]/[EPP]), Copy/Trace toggles, Binding index (i/j/k)
//   - CCG: Slash-category builder, combinator selector (>, <, >B, <B, >T, <T) & auto-compose
//   - Pregroup: Type-sequence builder (n, s, π, o, q + ^l/^r adjoints) & live algebraic reduction checker
//   - Montague: <e,t> type composer with FA/PM/PA/IFA auto-check, λ-term editor & TypeTheoryEngine bridge
//   - CxG: Form/Meaning/Pragmatics poles, co-index & inheritance editor
//   - Fusional Morphology: Portmanteau feature-bundle editor linked to lexicon entries & flexMeta.stemNames

window.VisualSyntaxInspector = (() => {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function schema() {
    return window.VisualSyntaxSchema;
  }

  // ==================== PREGROUP ALGEBRAIC REDUCTION CHECKER ====================

  function flattenPregroupString(doc) {
    const seq = [];
    for (const n of doc?.nodes || []) {
      const atoms = Array.isArray(n.pregroupTypes) && n.pregroupTypes.length
        ? n.pregroupTypes
        : [{ base: n.label || 'n', adjoints: [] }];
      atoms.forEach((pt, idx) => {
        seq.push({
          nodeId: n.id,
          word: n.word || n.label,
          atomIdx: idx,
          base: String(pt.base || 'n').trim(),
          adjoints: Array.isArray(pt.adjoints) ? [...pt.adjoints] : []
        });
      });
    }
    return seq;
  }

  function adjointWeight(adjs = []) {
    // l = -1, r = +1 (adjacent pair contracts iff same base and weight(left) + 1 === weight(right))
    let w = 0;
    for (const a of adjs) {
      if (a === 'l') w -= 1;
      else if (a === 'r') w += 1;
    }
    return w;
  }

  function formatPregroupAtomText(pt) {
    const adjs = (pt?.adjoints || []).join('');
    return `${pt?.base || 'n'}${adjs ? `^${adjs}` : ''}`;
  }

  function checkPregroupReduction(doc) {
    const stack = [];
    const steps = [];
    const seq = flattenPregroupString(doc);

    for (const item of seq) {
      if (stack.length) {
        const top = stack[stack.length - 1];
        if (top.base === item.base && adjointWeight(top.adjoints) + 1 === adjointWeight(item.adjoints)) {
          stack.pop();
          steps.push(`${formatPregroupAtomText(top)} · ${formatPregroupAtomText(item)} → 1`);
          continue;
        }
      }
      stack.push(item);
    }

    const residual = stack.map(formatPregroupAtomText);
    const reducesToS = residual.length === 1 && residual[0] === 's';
    const reducesTo1 = residual.length === 0;
    const valid = reducesToS || reducesTo1;

    return {
      valid,
      reducesToS,
      reducesTo1,
      residualText: residual.length ? residual.join(' · ') : '1',
      steps
    };
  }

  // ==================== HPSG AVM TEMPLATES & TAG COLLECTION ====================

  const HPSG_TEMPLATES = {
    'synsem-verb': () =>
      schema().createAvm('word', [
        { attr: 'SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: 'verb[fin]', tag: '1' },
        { attr: 'SYNSEM|LOC|CAT|VAL|SUBJ', valType: 'list', value: '< [2] NP >' },
        { attr: 'SYNSEM|LOC|CAT|VAL|COMPS', valType: 'list', value: '< [3] NP >' }
      ]),
    'synsem-noun': () =>
      schema().createAvm('synsem', [
        { attr: 'LOC|CAT|HEAD', valType: 'atom', value: 'noun[nom]', tag: '2' },
        { attr: 'LOC|CONT|INDEX', valType: 'atom', value: 'i[3sg]' }
      ]),
    'phon-syllable': () =>
      schema().createAvm('phon-constraint', [
        { attr: 'PHON|SYLL', valType: 'atom', value: '(C)V(C)' },
        { attr: 'PHON|ONSET', valType: 'atom', value: 'C' },
        { attr: 'PHON|CODA', valType: 'atom', value: 'sonorant' },
        { attr: 'PHON|HARMONY', valType: 'atom', value: '[±ATR]' }
      ]),
    'info-focus': () =>
      schema().createAvm('info-str-constraint', [
        { attr: 'INFO-STR|FOCUS', valType: 'atom', value: '+', tag: '2' },
        { attr: 'NONLOCAL|INHER|SLASH', valType: 'list', value: '{ [2] }' },
        { attr: 'PHON|PROSODY', valType: 'atom', value: 'pitch-accent' }
      ]),
    'info-topic': () =>
      schema().createAvm('info-str-constraint', [
        { attr: 'INFO-STR|TOPIC', valType: 'atom', value: '+', tag: '1' },
        { attr: 'INFO-STR|BACKGROUND', valType: 'atom', value: '-' },
        { attr: 'SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: 'noun', tag: '1' }
      ]),
    'hfp-principle': () =>
      schema().createAvm('headed-phrase', [
        { attr: 'SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: '', tag: '1' },
        {
          attr: 'HEAD-DTR|SYNSEM|LOC|CAT',
          valType: 'avm',
          subAvm: schema().createAvm('cat', [{ attr: 'HEAD', valType: 'atom', value: '', tag: '1' }])
        }
      ])
  };

  function collectAllTagsInDoc(doc) {
    const tags = new Set();
    const walkAvm = (avm) => {
      if (!avm) return;
      if (avm.tag) tags.add(String(avm.tag).trim());
      for (const r of avm.rows || []) {
        if (r.tag) tags.add(String(r.tag).trim());
        const m = String(r.value || '').match(/\[([A-Za-z0-9_]+)\]/g) || [];
        m.forEach((tok) => tags.add(tok.slice(1, -1)));
        if (r.valType === 'avm' && r.subAvm) walkAvm(r.subAvm);
      }
    };
    for (const n of doc?.nodes || []) {
      if (n.index) tags.add(String(n.index).trim());
      if (n.cxgSpec?.coIndex) tags.add(String(n.cxgSpec.coIndex).trim());
      walkAvm(n.avm);
    }
    for (const e of doc?.edges || []) {
      if (e.coIndex) tags.add(String(e.coIndex).trim());
    }
    return [...tags].filter(Boolean);
  }

  function resolveAvmByPath(rootAvm, pathStr) {
    if (!rootAvm) return null;
    if (pathStr === 'root') return rootAvm;
    const parts = pathStr.split('.').slice(1);
    let cur = rootAvm;
    for (const idx of parts) {
      cur = cur.rows?.[Number(idx)]?.subAvm;
      if (!cur) return null;
    }
    return cur;
  }

  function resolveRowByPath(rootAvm, rpathStr) {
    if (!rootAvm) return null;
    const parts = rpathStr.split('.').slice(1);
    let cur = rootAvm;
    for (let i = 0; i < parts.length - 1; i++) {
      cur = cur.rows?.[Number(parts[i])]?.subAvm;
      if (!cur) return null;
    }
    return cur.rows?.[Number(parts[parts.length - 1])] || null;
  }

  function renderAvmEditorHtml(avm, pathPrefix = 'root') {
    if (!avm) return '';
    return `
      <div style="border:1px solid var(--card-border, #94a3b8);border-left:3px solid #2563eb;border-radius:6px;padding:7px;margin-top:6px;background:var(--table-bg, #f8fafc);">
        <div class="row" style="gap:4px;margin-bottom:5px;flex-wrap:wrap;">
          <input class="vsi-avm-type mono" data-path="${esc(pathPrefix)}" value="${esc(avm.type || '')}" placeholder="sort (sign, word, cat)" style="width:135px;font-style:italic;font-size:11.5px;" />
          <input class="vsi-avm-tag mono" data-path="${esc(pathPrefix)}" value="${esc(avm.tag || '')}" placeholder="Tag [1]" style="width:58px;font-size:11.5px;" />
          <button type="button" class="btn ghost vsi-avm-add" data-path="${esc(pathPrefix)}" data-vtype="atom" style="padding:2px 6px;font-size:10.5px;">+ Feat</button>
          <button type="button" class="btn ghost vsi-avm-add" data-path="${esc(pathPrefix)}" data-vtype="list" style="padding:2px 6px;font-size:10.5px;">+ List</button>
          <button type="button" class="btn ghost vsi-avm-add" data-path="${esc(pathPrefix)}" data-vtype="avm" style="padding:2px 6px;font-size:10.5px;">+ Sub-AVM</button>
        </div>
        ${(avm.rows || [])
          .map((r, rIdx) => {
            const rp = `${pathPrefix}.${rIdx}`;
            return `
              <div style="margin-bottom:5px;padding-left:5px;border-left:1px dashed #cbd5e1;">
                <div class="row" style="gap:4px;flex-wrap:nowrap;">
                  <input class="vsi-avm-attr mono" data-rpath="${esc(rp)}" value="${esc(r.attr)}" placeholder="ATTR" style="width:118px;font-size:11px;text-transform:uppercase;" />
                  <input class="vsi-avm-rtag mono" data-rpath="${esc(rp)}" value="${esc(r.tag || '')}" placeholder="[1]" style="width:44px;font-size:11px;" />
                  ${
                    r.valType === 'avm'
                      ? `<span class="pill" style="font-size:10px;">AVM</span>`
                      : `<input class="vsi-avm-val mono" data-rpath="${esc(rp)}" value="${esc(r.value || '')}" placeholder="${r.valType === 'list' ? '< [1] NP >' : 'value'}" style="flex:1;min-width:75px;font-size:11px;" />`
                  }
                  <button type="button" class="btn danger vsi-avm-del" data-path="${esc(pathPrefix)}" data-ridx="${rIdx}" style="padding:2px 6px;font-size:10px;">×</button>
                </div>
                ${r.valType === 'avm' && r.subAvm ? renderAvmEditorHtml(r.subAvm, rp) : ''}
              </div>`;
          })
          .join('')}
      </div>
    `;
  }

  // ==================== MONTAGUE & CCG COMPOSITION HELPERS ====================

  function autoComposeNode(doc, node) {
    const S = schema();
    const vts = window.VisualTreeStudio;
    if (!S || !node) return;
    const kids = S.getChildren(doc, node.id);
    if (!kids.length) return;

    if (doc.formalism === 'ccg' && vts) {
      if (kids.length === 1) {
        if (node.rule === '>T') node.ccgCat = vts.forwardTypeRaise(kids[0].ccgCat || kids[0].label, 'S');
        else if (node.rule === '<T') node.ccgCat = vts.backwardTypeRaise(kids[0].ccgCat || kids[0].label, 'S');
        else node.ccgCat = kids[0].ccgCat || kids[0].label;
        node.label = node.ccgCat;
      } else {
        const res = vts.combineCCG(kids[0].ccgCat || kids[0].label, kids[1].ccgCat || kids[1].label);
        node.ccgCat = res.category;
        node.label = res.category;
        node.rule = res.rule;
      }
    } else if (doc.formalism === 'montague' && vts) {
      if (!node.montagueSpec) node.montagueSpec = S.createMontagueSpec();
      const lType = kids[0]?.montagueSpec?.semType || '';
      const rType = kids[1]?.montagueSpec?.semType || '';
      const res = vts.composeSemanticTypes(lType, rType || null, node.montagueSpec.compRule || 'AUTO');
      node.montagueSpec.semType = res.type;
      node.montagueSpec.compRule = res.rule || node.montagueSpec.compRule;
      node.rule = node.montagueSpec.compRule;
    }
  }

  // ==================== MAIN RENDER ====================

  function render(container, opts = {}) {
    if (!container) return;
    const S = schema();
    const doc = opts.doc;
    if (!S || !doc) {
      container.innerHTML = `<div class="card"><p style="color:var(--muted);font-size:12px;">No SyntaxDocument loaded.</p></div>`;
      return;
    }

    const formalism = doc.formalism || 'hpsg';
    const lexicon = Array.isArray(opts.lexicon)
      ? opts.lexicon
      : Array.isArray(opts.parser?.lexicon)
      ? opts.parser.lexicon
      : [];

    const selectedEdge = opts.selectedEdgeId
      ? (doc.edges || []).find((e) => e.id === opts.selectedEdgeId) || null
      : null;
    const selectedNode = opts.selectedNodeId
      ? (doc.nodes || []).find((n) => n.id === opts.selectedNodeId) || doc.nodes?.[0] || null
      : doc.nodes?.[0] || null;

    const notify = (reason = 'edit') => {
      doc.updatedAt = new Date().toISOString();
      opts.onDocChange?.(doc, reason);
    };

    // Edge Inspector (if an edge is currently selected)
    const edgeHtml = selectedEdge
      ? `
        <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #d97706;">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <strong style="font-size:12px;">Selected Edge (${esc(selectedEdge.type)})</strong>
            <button type="button" class="btn danger" id="vsi-del-edge" style="padding:2px 7px;font-size:10.5px;">Delete Edge</button>
          </div>
          <div class="grid-2" style="gap:6px;">
            <label style="font-size:11px;">Edge Label
              <input id="vsi-edge-lbl" value="${esc(selectedEdge.label)}" style="width:100%;" />
            </label>
            <label style="font-size:11px;">Co-Index / Tag
              <input id="vsi-edge-idx" class="mono" value="${esc(selectedEdge.coIndex)}" placeholder="i, 1, x" style="width:100%;" />
            </label>
          </div>
        </div>
      `
      : '';

    if (!selectedNode) {
      container.innerHTML = `${edgeHtml}<div class="card"><p style="color:var(--muted);font-size:12px;">Select a node on the canvas to inspect its properties.</p></div>`;
      wireEdgeEvents(container, doc, selectedEdge, opts, notify);
      return;
    }

    const n = selectedNode;
    const allTags = collectAllTagsInDoc(doc);
    const isRoot = doc.rootId === n.id;

    // Formalism-specific section HTML
    let formalismSectionHtml = '';

    if (formalism === 'hpsg') {
      if (!n.avm) n.avm = S.createAvm('sign', []);
      formalismSectionHtml = `
        <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #2563eb;">
          <div class="row" style="justify-content:space-between;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
            <strong style="font-size:12px;">HPSG AVM & Re-Entrancy</strong>
            <select id="vsi-hpsg-tpl" style="font-size:11px;">
              <option value="">Insert AVM Template...</option>
              <option value="synsem-verb">SYNSEM: Transitive Verb</option>
              <option value="synsem-noun">SYNSEM: Nominal Sign</option>
              <option value="phon-syllable">PHON: Syllable & Harmony</option>
              <option value="info-focus">INFO-STR: Fronted Focus + SLASH</option>
              <option value="info-topic">INFO-STR: Topic Constraint</option>
              <option value="hfp-principle">Principle: Head Feature (HFP)</option>
            </select>
          </div>
          ${
            allTags.length
              ? `<div class="row" style="gap:4px;flex-wrap:wrap;margin-bottom:6px;font-size:10.5px;">
                   <span style="color:var(--muted);">Re-entrancy tags:</span>
                   ${allTags.map((t) => `<button type="button" class="pill vsi-tag-pick" data-tag="${esc(t)}" style="cursor:pointer;border:1px solid #818cf8;">[${esc(t)}]</button>`).join('')}
                 </div>`
              : ''
          }
          <div class="grid-2" style="gap:6px;margin-bottom:4px;">
            <label style="font-size:11px;">HPSG Role
              <select id="vsi-hpsg-role" style="width:100%;">
                ${['', 'Mother', 'Head-Dtr', 'Non-Head-Dtr', 'Subj-Dtr', 'Comp-Dtr', 'Filler-Dtr', 'Adjunct-Dtr', 'Constraint']
                  .map((r) => `<option value="${esc(r)}" ${n.hpsgRole === r ? 'selected' : ''}>${r || '(None)'}</option>`)
                  .join('')}
              </select>
            </label>
            <label style="font-size:11px;">ID Schema / Rule
              <input id="vsi-node-rule" value="${esc(n.rule)}" placeholder="Head-Filler Schema" style="width:100%;" />
            </label>
          </div>
          <div id="vsi-avm-host">${renderAvmEditorHtml(n.avm, 'root')}</div>
        </div>
      `;
    } else if (formalism === 'rrg') {
      if (!n.rrg) n.rrg = { layer: 'CORE', nodeType: 'RP', macrorole: 'NONE', projection: 'constituent', operatorScope: '' };
      formalismSectionHtml = `
        <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #0284c7;">
          <strong style="font-size:12px;display:block;margin-bottom:6px;">RRG Layer, Node & Operator Projection</strong>
          <div class="grid-2" style="gap:6px;">
            <label style="font-size:11px;">Projection
              <select id="vsi-rrg-proj" style="width:100%;">
                <option value="constituent" ${n.rrg.projection !== 'operator' ? 'selected' : ''}>Constituent (Top)</option>
                <option value="operator" ${n.rrg.projection === 'operator' ? 'selected' : ''}>Operator (Bottom)</option>
              </select>
            </label>
            <label style="font-size:11px;">RRG Layer
              <select id="vsi-rrg-layer" style="width:100%;">
                ${['CLAUSE', 'CORE', 'NUCLEUS', 'PERIPHERY', 'SLOT', 'OPERATOR']
                  .map((v) => `<option value="${v}" ${n.rrg.layer === v ? 'selected' : ''}>${v}</option>`)
                  .join('')}
              </select>
            </label>
            <label style="font-size:11px;">Syntactic Node
              <select id="vsi-rrg-node" style="width:100%;">
                ${['CLAUSE', 'CORE', 'NUC', 'RP', 'NP', 'PP', 'PrCS', 'PoCS', 'ADV', 'MOD', 'OP', 'CLM']
                  .map((v) => `<option value="${v}" ${n.rrg.nodeType === v ? 'selected' : ''}>${v}</option>`)
                  .join('')}
              </select>
            </label>
            <label style="font-size:11px;">Macrorole
              <select id="vsi-rrg-macro" style="width:100%;">
                ${['NONE', 'ACTOR', 'UNDERGOER', 'PRED', 'ARG', 'OBL']
                  .map((v) => `<option value="${v}" ${n.rrg.macrorole === v ? 'selected' : ''}>${v}</option>`)
                  .join('')}
              </select>
            </label>
          </div>
          ${
            n.rrg.projection === 'operator'
              ? `<label style="font-size:11px;display:block;margin-top:6px;">Operator Scope (IF / TNS / ASP / MOD / NEG)
                   <input id="vsi-rrg-opscope" value="${esc(n.rrg.operatorScope || '')}" placeholder="e.g. CLAUSE (IF: INT)" style="width:100%;" />
                 </label>`
              : ''
          }
        </div>
      `;
    } else if (formalism === 'mp') {
      formalismSectionHtml = `
        <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #dc2626;">
          <strong style="font-size:12px;display:block;margin-bottom:6px;">Minimalist Program / PSG Features & Binding</strong>
          <label style="font-size:11px;display:block;margin-bottom:6px;">Feature Bundle (comma-separated, e.g. [uPhi], [iWH], [EPP], [uCase])
            <input id="vsi-mp-feats" class="mono" value="${esc((n.features || []).join(', '))}" style="width:100%;" />
          </label>
          <div class="row" style="gap:10px;flex-wrap:wrap;font-size:11.5px;margin-bottom:6px;">
            <label><input type="checkbox" id="vsi-mp-copy" ${n.isCopy ? 'checked' : ''} /> Strikethrough Copy (<XP>)</label>
            <label><input type="checkbox" id="vsi-mp-trace" ${n.isTrace ? 'checked' : ''} /> Trace (t_i)</label>
            <label><input type="checkbox" id="vsi-mp-tri" ${n.triangle ? 'checked' : ''} /> Triangle / Roof</label>
          </div>
          <label style="font-size:11px;display:block;">Binding / Movement Index (i, j, k)
            <input id="vsi-mp-idx" class="mono" value="${esc(n.index || '')}" placeholder="i" style="width:90px;" />
          </label>
        </div>
      `;
    } else if (formalism === 'ccg') {
      formalismSectionHtml = `
        <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #059669;">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <strong style="font-size:12px;">CCG Slash Category & Combinator</strong>
            <button type="button" class="btn secondary" id="vsi-ccg-compose" style="padding:2px 7px;font-size:10.5px;">⚡ Auto-Compose</button>
          </div>
          <div class="grid-2" style="gap:6px;margin-bottom:6px;">
            <label style="font-size:11px;">Slash Category
              <input id="vsi-ccg-cat" class="mono" value="${esc(n.ccgCat || n.label)}" placeholder="(S\\NP)/NP" style="width:100%;" />
            </label>
            <label style="font-size:11px;">Combinator Rule
              <select id="vsi-ccg-rule" style="width:100%;">
                ${['', '>', '<', '>B', '<B', '>B×', '<B×', '>T', '<T', '>S', '<S', '<&>']
                  .map((r) => `<option value="${esc(r)}" ${n.rule === r ? 'selected' : ''}>${r || '(Lex / Leaf)'}</option>`)
                  .join('')}
              </select>
            </label>
          </div>
          <div class="row" style="gap:4px;flex-wrap:wrap;">
            ${['NP', 'N', 'S', 'S\\NP', '(S\\NP)/NP', 'NP/N', 'S/(S\\NP)'].map(
              (cat) => `<button type="button" class="btn ghost vsi-ccg-quick" data-cat="${esc(cat)}" style="padding:2px 6px;font-size:10.5px;">${esc(cat)}</button>`
            ).join('')}
          </div>
        </div>
      `;
    } else if (formalism === 'pregroup') {
      if (!Array.isArray(n.pregroupTypes)) n.pregroupTypes = [S.createPregroupAtom('n', [])];
      const red = checkPregroupReduction(doc);
      formalismSectionHtml = `
        <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #2563eb;">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <strong style="font-size:12px;">Pregroup Type Sequence & Reduction</strong>
            <span class="pill" style="background:${red.valid ? '#dcfce7' : '#fee2e2'};color:${red.valid ? '#166534' : '#991b1b'};">
              ${red.valid ? `✓ Reduces to ${esc(red.residualText)}` : `Residual: ${esc(red.residualText)}`}
            </span>
          </div>
          <div style="margin-bottom:6px;">
            ${n.pregroupTypes
              .map(
                (pt, idx) => `
              <div class="row" style="gap:4px;margin-bottom:4px;align-items:center;">
                <select class="vsi-pg-base mono" data-idx="${idx}" style="width:62px;">
                  ${['n', 's', 'π', 'o', 'q', 'a', 'p', 'c'].map((b) => `<option value="${b}" ${pt.base === b ? 'selected' : ''}>${b}</option>`).join('')}
                </select>
                <span class="mono" style="min-width:34px;font-size:11.5px;font-weight:700;">^${esc((pt.adjoints || []).join('') || '0')}</span>
                <button type="button" class="btn ghost vsi-pg-adj" data-idx="${idx}" data-adj="l" style="padding:2px 6px;font-size:10.5px;">+l</button>
                <button type="button" class="btn ghost vsi-pg-adj" data-idx="${idx}" data-adj="r" style="padding:2px 6px;font-size:10.5px;">+r</button>
                <button type="button" class="btn ghost vsi-pg-adj" data-idx="${idx}" data-adj="clear" style="padding:2px 6px;font-size:10.5px;">Clr</button>
                <button type="button" class="btn danger vsi-pg-del" data-idx="${idx}" style="padding:2px 6px;font-size:10px;">×</button>
              </div>`
              )
              .join('')}
          </div>
          <button type="button" class="btn secondary" id="vsi-pg-add-atom" style="padding:2px 8px;font-size:11px;">+ Add Type Atom</button>
          ${
            red.steps.length
              ? `<div class="mono" style="margin-top:6px;padding:5px 7px;background:var(--table-bg, #f8fafc);border-radius:4px;font-size:10.5px;">${red.steps.map(esc).join('<br/>')}</div>`
              : ''
          }
        </div>
      `;
    } else if (formalism === 'montague') {
      if (!n.montagueSpec) n.montagueSpec = S.createMontagueSpec();
      const tt = window.TypeTheoryEngine;
      formalismSectionHtml = `
        <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #6d28d9;">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <strong style="font-size:12px;">Montague Grammar (<e,t>) & λ-Calculus</strong>
            <button type="button" class="btn secondary" id="vsi-mg-compose" style="padding:2px 7px;font-size:10.5px;">⚡ Auto-Check Type</button>
          </div>
          <div class="grid-2" style="gap:6px;margin-bottom:6px;">
            <label style="font-size:11px;">Semantic Type
              <input id="vsi-mg-type" class="mono" value="${esc(n.montagueSpec.semType)}" placeholder="<e,t>, <<e,t>,t>" style="width:100%;" />
            </label>
            <label style="font-size:11px;">Composition Rule
              <select id="vsi-mg-rule" style="width:100%;">
                ${['', ...S.MONTAGUE_COMP_RULES].map((r) => `<option value="${esc(r)}" ${n.montagueSpec.compRule === r ? 'selected' : ''}>${r || '(Auto)'}</option>`).join('')}
              </select>
            </label>
          </div>
          <label style="font-size:11px;display:block;margin-bottom:6px;">λ-Expression Denotation
            <input id="vsi-mg-lam" class="mono" value="${esc(n.montagueSpec.lambdaExpr)}" placeholder="λx. run'(x)" style="width:100%;" />
          </label>
          ${
            tt
              ? `<div style="padding-top:5px;border-top:1px dashed var(--card-border, #cbd5e1);font-size:11px;">
                   <div class="row" style="justify-content:space-between;">
                     <strong>TypeTheoryEngine Bridge</strong>
                     <button type="button" class="btn ghost" id="vsi-mg-tt-sync" style="padding:2px 6px;font-size:10.5px;">Sync → Π/Σ Type</button>
                   </div>
                 </div>`
              : ''
          }
        </div>
      `;
    } else if (formalism === 'cxg') {
      if (!n.cxgSpec) n.cxgSpec = { formPole: '', meaningPole: '', pragmaticsPole: '', inheritanceParent: '', coIndex: '' };
      formalismSectionHtml = `
        <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #7c3aed;">
          <strong style="font-size:12px;display:block;margin-bottom:6px;">Construction Grammar (CxG) Form ↔ Meaning</strong>
          <label style="font-size:11px;display:block;margin-bottom:5px;">Form Pole (SYN / PHON)
            <input id="vsi-cxg-form" class="mono" value="${esc(n.cxgSpec.formPole)}" placeholder="[Subj_i V Obj1_j Obj2_k]" style="width:100%;" />
          </label>
          <label style="font-size:11px;display:block;margin-bottom:5px;">Meaning Pole (SEM / Frame)
            <input id="vsi-cxg-mean" class="mono" value="${esc(n.cxgSpec.meaningPole)}" placeholder="CAUSE-RECEIVE(Agt_i, Rec_j, Thm_k)" style="width:100%;" />
          </label>
          <div class="grid-2" style="gap:6px;">
            <label style="font-size:11px;">Pragmatics / Info-Str
              <input id="vsi-cxg-prag" value="${esc(n.cxgSpec.pragmaticsPole)}" placeholder="Topic / Focus" style="width:100%;" />
            </label>
            <label style="font-size:11px;">Inheritance Parent
              <input id="vsi-cxg-parent" value="${esc(n.cxgSpec.inheritanceParent)}" placeholder="Arg-Structure-Cxn" style="width:100%;" />
            </label>
          </div>
        </div>
      `;
    }

    // Fusional Morphology Section (cross-formalism)
    const fm = n.fusionalMorphology || S.createFusionalMorphology({ surface: n.word });
    const matchedLex = lexicon.find(
      (lx) =>
        (fm.lexemeId && lx.id === fm.lexemeId) ||
        (n.word && String(lx.form || '').toLowerCase() === String(n.word).toLowerCase())
    );
    const stemNames = Array.isArray(matchedLex?.flexMeta?.stemNames) ? matchedLex.flexMeta.stemNames : [];

    const fusionalHtml = `
      <div class="card" style="padding:8px 10px;margin-bottom:8px;border-left:4px solid #0f766e;">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;gap:6px;">
          <strong style="font-size:12px;">🧬 Fusional Morphology & FLEx Stem Link</strong>
          ${
            lexicon.length
              ? `<select id="vsi-fus-lex" style="max-width:165px;font-size:11px;">
                   <option value="">Link Lexicon Entry...</option>
                   ${lexicon.slice(0, 80).map((lx) => `<option value="${esc(lx.id)}" ${fm.lexemeId === lx.id ? 'selected' : ''}>${esc(lx.form)} (${esc(lx.pos)} = ${esc(lx.gloss)})</option>`).join('')}
                 </select>`
              : ''
          }
        </div>
        <div class="grid-2" style="gap:6px;margin-bottom:5px;">
          <label style="font-size:11px;">Portmanteau Features (dot-separated)
            <input id="vsi-fus-feats" class="mono" value="${esc((fm.fusionalFeatures || []).join('.'))}" placeholder="1SG.ERG.PST.PFV" style="width:100%;" />
          </label>
          <label style="font-size:11px;">Leipzig Gloss
            <input id="vsi-fus-gloss" class="mono" value="${esc(fm.gloss || '')}" placeholder="see.1SG.ERG.PST" style="width:100%;" />
          </label>
          <label style="font-size:11px;">Morphemes / Template
            <input id="vsi-fus-morph" class="mono" value="${esc((fm.morphemes || []).join('-'))}" placeholder="k-it-a or C1aC2iC3" style="width:100%;" />
          </label>
          <label style="font-size:11px;">FLEx Stem Name
            ${
              stemNames.length
                ? `<select id="vsi-fus-stem" style="width:100%;">
                     <option value="">(Default Stem)</option>
                     ${stemNames.map((sn) => `<option value="${esc(sn.name)}" ${fm.stemName === sn.name ? 'selected' : ''}>${esc(sn.name)} (${esc(sn.stemForm)})</option>`).join('')}
                   </select>`
                : `<input id="vsi-fus-stem" value="${esc(fm.stemName || '')}" placeholder="e.g. Irrealis" style="width:100%;" />`
            }
          </label>
        </div>
        <label style="font-size:11px;display:block;">Conditioned Allomorph Env (phon / morph / syn)
          <input id="vsi-fus-env" class="mono" value="${esc(fm.allomorphEnv || '')}" placeholder="e.g. V_V or [IRR,PL]" style="width:100%;" />
        </label>
      </div>
    `;

    // HPSG / Parser Constraint Metadata Section (Document-level)
    const cm = doc.constraintMeta || S.createConstraintMeta();
    const constraintMetaHtml = `
      <div class="card" style="padding:8px 10px;margin-bottom:0;border-left:4px solid #f59e0b;">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;">
          <label style="font-size:12px;font-weight:700;cursor:pointer;">
            <input type="checkbox" id="vsi-cm-en" ${cm.isConstraint ? 'checked' : ''} /> ⚖️ Compile as Parser / AI Guardrail Constraint
          </label>
        </div>
        ${
          cm.isConstraint
            ? `<div class="grid-2" style="gap:6px;margin-bottom:5px;">
                 <label style="font-size:11px;">Constraint Domain
                   <select id="vsi-cm-dom" style="width:100%;">
                     <option value="grammar" ${cm.domain === 'grammar' ? 'selected' : ''}>Grammatical (HPSG/RRG)</option>
                     <option value="phonotactics" ${cm.domain === 'phonotactics' ? 'selected' : ''}>Phonotactic (PHON/Syll)</option>
                     <option value="info-structure" ${cm.domain === 'info-structure' ? 'selected' : ''}>Information Structure (TOP/FOC)</option>
                   </select>
                 </label>
                 <label style="font-size:11px;">Operator
                   <select id="vsi-cm-op" style="width:100%;">
                     ${S.CONSTRAINT_OPERATORS.map((op) => `<option value="${op}" ${cm.operator === op ? 'selected' : ''}>${op}</option>`).join('')}
                   </select>
                 </label>
                 <label style="font-size:11px;">Constraint Name
                   <input id="vsi-cm-name" value="${esc(cm.name || doc.title)}" style="width:100%;" />
                 </label>
                 <label style="font-size:11px;">Target POS / Node
                   <input id="vsi-cm-pos" class="mono" value="${esc(cm.targetPos || '')}" placeholder="V, N, PRON (optional)" style="width:100%;" />
                 </label>
               </div>
               ${
                 cm.domain === 'phonotactics'
                   ? `<label style="font-size:11px;display:block;margin-bottom:5px;">Phonotactic Regex / Rule (e.g. ^[^aeiou]{3} forbidden)
                        <input id="vsi-cm-phon" class="mono" value="${esc(cm.phonotacticPattern || '')}" style="width:100%;" />
                      </label>`
                   : ''
               }
               ${
                 cm.domain === 'info-structure'
                   ? `<label style="font-size:11px;display:block;margin-bottom:5px;">Info-Structure Role
                        <select id="vsi-cm-info" style="width:100%;">
                          ${['', 'FOCUS', 'TOPIC', 'BACKGROUND', 'CONTRAST'].map((r) => `<option value="${r}" ${cm.infoStructRole === r ? 'selected' : ''}>${r || '(Any)'}</option>`).join('')}
                        </select>
                      </label>`
                   : ''
               }
               <label style="font-size:11px;display:block;">AI Agent Repair Hint
                 <input id="vsi-cm-hint" value="${esc(cm.repairHint || '')}" placeholder="Instruction fed back to AI if violated..." style="width:100%;" />
               </label>`
            : `<div style="font-size:11px;color:var(--muted);">Enable to compile this diagram into the active language's parser & AI guardrails.</div>`
        }
      </div>
    `;

    container.innerHTML = `
      ${edgeHtml}
      <div class="card" style="padding:8px 10px;margin-bottom:8px;">
        <div class="row" style="justify-content:space-between;margin-bottom:6px;gap:6px;">
          <strong style="font-size:12.5px;">Node Inspector (${esc(formalism.toUpperCase())})</strong>
          <div class="row" style="gap:4px;">
            ${!isRoot && doc.nodes.length > 1 ? `<button type="button" class="btn danger" id="vsi-del-node" style="padding:2px 7px;font-size:10.5px;">Delete Node</button>` : ''}
          </div>
        </div>
        <div class="grid-2" style="gap:6px;">
          <label style="font-size:11px;">Node Label
            <input id="vsi-n-label" value="${esc(n.label)}" style="width:100%;" />
          </label>
          <label style="font-size:11px;">Terminal / Word
            <input id="vsi-n-word" value="${esc(n.word)}" placeholder="surface form" style="width:100%;" />
          </label>
        </div>
      </div>
      ${formalismSectionHtml}
      ${fusionalHtml}
      ${constraintMetaHtml}
    `;

    wireEdgeEvents(container, doc, selectedEdge, opts, notify);

    // Core Node bindings
    container.querySelector('#vsi-n-label').oninput = (e) => {
      n.label = e.target.value;
      notify('node-label');
    };
    container.querySelector('#vsi-n-word').oninput = (e) => {
      n.word = e.target.value;
      if (n.fusionalMorphology) n.fusionalMorphology.surface = e.target.value;
      notify('node-word');
    };

    const delNodeBtn = container.querySelector('#vsi-del-node');
    if (delNodeBtn) {
      delNodeBtn.onclick = () => {
        doc.nodes = doc.nodes.filter((x) => x.id !== n.id);
        doc.edges = doc.edges.filter((e) => e.from !== n.id && e.to !== n.id);
        const nextSel = doc.rootId && doc.nodes.some((x) => x.id === doc.rootId) ? doc.rootId : doc.nodes[0]?.id || null;
        notify('delete-node');
        opts.onSelectNode?.(nextSel);
      };
    }

    // Formalism-specific bindings
    if (formalism === 'hpsg') {
      container.querySelector('#vsi-hpsg-tpl').onchange = (e) => {
        const fn = HPSG_TEMPLATES[e.target.value];
        if (!fn) return;
        n.avm = fn();
        if (e.target.value === 'phon-syllable') {
          doc.constraintMeta.isConstraint = true;
          doc.constraintMeta.domain = 'phonotactics';
        } else if (e.target.value.startsWith('info-')) {
          doc.constraintMeta.isConstraint = true;
          doc.constraintMeta.domain = 'info-structure';
          doc.constraintMeta.infoStructRole = e.target.value === 'info-focus' ? 'FOCUS' : 'TOPIC';
        }
        notify('hpsg-template');
        render(container, opts);
      };
      container.querySelector('#vsi-hpsg-role').onchange = (e) => {
        n.hpsgRole = e.target.value;
        notify('hpsg-role');
      };
      container.querySelector('#vsi-node-rule').oninput = (e) => {
        n.rule = e.target.value;
        notify('node-rule');
      };
      container.querySelectorAll('.vsi-tag-pick').forEach((btn) => {
        btn.onclick = () => opts.onTagHighlight?.(btn.dataset.tag);
      });

      container.querySelectorAll('.vsi-avm-type').forEach((inp) => {
        inp.oninput = () => {
          const t = resolveAvmByPath(n.avm, inp.dataset.path);
          if (t) { t.type = inp.value; notify('avm'); }
        };
      });
      container.querySelectorAll('.vsi-avm-tag').forEach((inp) => {
        inp.oninput = () => {
          const t = resolveAvmByPath(n.avm, inp.dataset.path);
          if (t) { t.tag = inp.value; notify('avm'); }
        };
      });
      container.querySelectorAll('.vsi-avm-add').forEach((btn) => {
        btn.onclick = () => {
          const t = resolveAvmByPath(n.avm, btn.dataset.path);
          if (!t) return;
          const vt = btn.dataset.vtype;
          t.rows.push({
            attr: vt === 'list' ? 'VAL|COMPS' : vt === 'avm' ? 'CAT' : 'HEAD',
            valType: vt,
            value: vt === 'list' ? '< >' : 'val',
            tag: '',
            subAvm: vt === 'avm' ? S.createAvm('cat', [{ attr: 'HEAD', valType: 'atom', value: 'verb' }]) : null
          });
          notify('avm-add-row');
          render(container, opts);
        };
      });
      container.querySelectorAll('.vsi-avm-del').forEach((btn) => {
        btn.onclick = () => {
          const t = resolveAvmByPath(n.avm, btn.dataset.path);
          if (t) {
            t.rows.splice(Number(btn.dataset.ridx), 1);
            notify('avm-del-row');
            render(container, opts);
          }
        };
      });
      container.querySelectorAll('.vsi-avm-attr').forEach((inp) => {
        inp.oninput = () => {
          const r = resolveRowByPath(n.avm, inp.dataset.rpath);
          if (r) { r.attr = inp.value.toUpperCase(); notify('avm'); }
        };
      });
      container.querySelectorAll('.vsi-avm-rtag').forEach((inp) => {
        inp.oninput = () => {
          const r = resolveRowByPath(n.avm, inp.dataset.rpath);
          if (r) { r.tag = inp.value; notify('avm'); }
        };
      });
      container.querySelectorAll('.vsi-avm-val').forEach((inp) => {
        inp.oninput = () => {
          const r = resolveRowByPath(n.avm, inp.dataset.rpath);
          if (r) { r.value = inp.value; notify('avm'); }
        };
      });
    } else if (formalism === 'rrg') {
      container.querySelector('#vsi-rrg-proj').onchange = (e) => {
        n.rrg.projection = e.target.value;
        notify('rrg');
        render(container, opts);
      };
      container.querySelector('#vsi-rrg-layer').onchange = (e) => { n.rrg.layer = e.target.value; notify('rrg'); };
      container.querySelector('#vsi-rrg-node').onchange = (e) => { n.rrg.nodeType = e.target.value; notify('rrg'); };
      container.querySelector('#vsi-rrg-macro').onchange = (e) => { n.rrg.macrorole = e.target.value; notify('rrg'); };
      const opInp = container.querySelector('#vsi-rrg-opscope');
      if (opInp) opInp.oninput = (e) => { n.rrg.operatorScope = e.target.value; notify('rrg'); };
    } else if (formalism === 'mp') {
      container.querySelector('#vsi-mp-feats').oninput = (e) => {
        n.features = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
        notify('mp-feats');
      };
      container.querySelector('#vsi-mp-copy').onchange = (e) => { n.isCopy = e.target.checked; notify('mp-copy'); };
      container.querySelector('#vsi-mp-trace').onchange = (e) => { n.isTrace = e.target.checked; notify('mp-trace'); };
      container.querySelector('#vsi-mp-tri').onchange = (e) => { n.triangle = e.target.checked; notify('mp-tri'); };
      container.querySelector('#vsi-mp-idx').oninput = (e) => { n.index = e.target.value.trim(); notify('mp-idx'); };
    } else if (formalism === 'ccg') {
      container.querySelector('#vsi-ccg-cat').oninput = (e) => { n.ccgCat = e.target.value; n.label = e.target.value; notify('ccg'); };
      container.querySelector('#vsi-ccg-rule').onchange = (e) => { n.rule = e.target.value; notify('ccg'); };
      container.querySelector('#vsi-ccg-compose').onclick = () => { autoComposeNode(doc, n); notify('ccg-compose'); render(container, opts); };
      container.querySelectorAll('.vsi-ccg-quick').forEach((btn) => {
        btn.onclick = () => { n.ccgCat = btn.dataset.cat; n.label = btn.dataset.cat; notify('ccg'); render(container, opts); };
      });
    } else if (formalism === 'pregroup') {
      container.querySelectorAll('.vsi-pg-base').forEach((sel) => {
        sel.onchange = () => {
          n.pregroupTypes[Number(sel.dataset.idx)].base = sel.value;
          n.label = n.pregroupTypes.map(formatPregroupAtomText).join(' · ');
          notify('pregroup');
          render(container, opts);
        };
      });
      container.querySelectorAll('.vsi-pg-adj').forEach((btn) => {
        btn.onclick = () => {
          const pt = n.pregroupTypes[Number(btn.dataset.idx)];
          if (!pt) return;
          if (btn.dataset.adj === 'clear') pt.adjoints = [];
          else pt.adjoints.push(btn.dataset.adj);
          n.label = n.pregroupTypes.map(formatPregroupAtomText).join(' · ');
          notify('pregroup');
          render(container, opts);
        };
      });
      container.querySelectorAll('.vsi-pg-del').forEach((btn) => {
        btn.onclick = () => {
          n.pregroupTypes.splice(Number(btn.dataset.idx), 1);
          n.label = n.pregroupTypes.map(formatPregroupAtomText).join(' · ') || 'n';
          notify('pregroup');
          render(container, opts);
        };
      });
      container.querySelector('#vsi-pg-add-atom').onclick = () => {
        n.pregroupTypes.push(S.createPregroupAtom('n', []));
        n.label = n.pregroupTypes.map(formatPregroupAtomText).join(' · ');
        notify('pregroup');
        render(container, opts);
      };
    } else if (formalism === 'montague') {
      container.querySelector('#vsi-mg-type').oninput = (e) => { n.montagueSpec.semType = e.target.value; notify('montague'); };
      container.querySelector('#vsi-mg-rule').onchange = (e) => { n.montagueSpec.compRule = e.target.value; n.rule = e.target.value; notify('montague'); };
      container.querySelector('#vsi-mg-lam').oninput = (e) => { n.montagueSpec.lambdaExpr = e.target.value; notify('montague'); };
      container.querySelector('#vsi-mg-compose').onclick = () => { autoComposeNode(doc, n); notify('montague-compose'); render(container, opts); };
      const ttBtn = container.querySelector('#vsi-mg-tt-sync');
      if (ttBtn) {
        ttBtn.onclick = () => {
          n.typeTheory = {
            context: 'Γ',
            term: n.montagueSpec.lambdaExpr || n.word || 't',
            typeExpr: n.montagueSpec.semType || 'T'
          };
          notify('type-theory-sync');
        };
      }
    } else if (formalism === 'cxg') {
      container.querySelector('#vsi-cxg-form').oninput = (e) => { n.cxgSpec.formPole = e.target.value; notify('cxg'); };
      container.querySelector('#vsi-cxg-mean').oninput = (e) => { n.cxgSpec.meaningPole = e.target.value; notify('cxg'); };
      container.querySelector('#vsi-cxg-prag').oninput = (e) => { n.cxgSpec.pragmaticsPole = e.target.value; notify('cxg'); };
      container.querySelector('#vsi-cxg-parent').oninput = (e) => { n.cxgSpec.inheritanceParent = e.target.value; notify('cxg'); };
    }

    // Fusional Morphology bindings
    const ensureFm = () => {
      if (!n.fusionalMorphology) n.fusionalMorphology = S.createFusionalMorphology({ surface: n.word });
      return n.fusionalMorphology;
    };
    const lexSel = container.querySelector('#vsi-fus-lex');
    if (lexSel) {
      lexSel.onchange = () => {
        const entry = lexicon.find((x) => x.id === lexSel.value);
        if (!entry) return;
        const targetFm = ensureFm();
        targetFm.lexemeId = entry.id;
        targetFm.surface = entry.form || n.word;
        targetFm.gloss = entry.gloss || targetFm.gloss;
        targetFm.translation = entry.translation || entry.gloss || '';
        n.word = entry.form || n.word;
        notify('fusional-lex-link');
        render(container, opts);
      };
    }
    container.querySelector('#vsi-fus-feats').oninput = (e) => {
      const targetFm = ensureFm();
      targetFm.fusionalFeatures = e.target.value.split(/[.,;\s]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
      if (!targetFm.gloss) targetFm.gloss = targetFm.fusionalFeatures.join('.');
      notify('fusional');
    };
    container.querySelector('#vsi-fus-gloss').oninput = (e) => { ensureFm().gloss = e.target.value; notify('fusional'); };
    container.querySelector('#vsi-fus-morph').oninput = (e) => {
      ensureFm().morphemes = e.target.value.split('-').map((s) => s.trim()).filter(Boolean);
      notify('fusional');
    };
    container.querySelector('#vsi-fus-stem').onchange = (e) => { ensureFm().stemName = e.target.value; notify('fusional'); };
    container.querySelector('#vsi-fus-env').oninput = (e) => { ensureFm().allomorphEnv = e.target.value; notify('fusional'); };

    // Constraint Metadata bindings
    container.querySelector('#vsi-cm-en').onchange = (e) => {
      doc.constraintMeta.isConstraint = e.target.checked;
      notify('constraint-meta');
      render(container, opts);
    };
    if (doc.constraintMeta.isConstraint) {
      container.querySelector('#vsi-cm-dom').onchange = (e) => {
        doc.constraintMeta.domain = e.target.value;
        notify('constraint-meta');
        render(container, opts);
      };
      container.querySelector('#vsi-cm-op').onchange = (e) => { doc.constraintMeta.operator = e.target.value; notify('constraint-meta'); };
      container.querySelector('#vsi-cm-name').oninput = (e) => { doc.constraintMeta.name = e.target.value; notify('constraint-meta'); };
      container.querySelector('#vsi-cm-pos').oninput = (e) => { doc.constraintMeta.targetPos = e.target.value.trim().toUpperCase() || null; notify('constraint-meta'); };
      container.querySelector('#vsi-cm-hint').oninput = (e) => { doc.constraintMeta.repairHint = e.target.value; notify('constraint-meta'); };
      const phonInp = container.querySelector('#vsi-cm-phon');
      if (phonInp) phonInp.oninput = (e) => { doc.constraintMeta.phonotacticPattern = e.target.value; notify('constraint-meta'); };
      const infoSel = container.querySelector('#vsi-cm-info');
      if (infoSel) infoSel.onchange = (e) => { doc.constraintMeta.infoStructRole = e.target.value; notify('constraint-meta'); };
    }
  }

  function wireEdgeEvents(container, doc, selectedEdge, opts, notify) {
    if (!selectedEdge) return;
    const lbl = container.querySelector('#vsi-edge-lbl');
    const idx = container.querySelector('#vsi-edge-idx');
    const del = container.querySelector('#vsi-del-edge');
    if (lbl) lbl.oninput = (e) => { selectedEdge.label = e.target.value; notify('edge'); };
    if (idx) idx.oninput = (e) => { selectedEdge.coIndex = e.target.value.trim(); notify('edge'); };
    if (del) {
      del.onclick = () => {
        doc.edges = doc.edges.filter((e) => e.id !== selectedEdge.id);
        notify('delete-edge');
        opts.onSelectEdge?.(null, null);
      };
    }
  }

  return {
    render,
    checkPregroupReduction,
    autoComposeNode,
    HPSG_TEMPLATES
  };
})();