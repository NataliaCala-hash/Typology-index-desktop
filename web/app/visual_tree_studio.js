// web/app/visual_tree_studio.js
// Complete WYSIWYG Syntax Tree, HPSG AVM (Trees, Derivations & Grammatical Constraints),
// Recursive <e,t> Semantic Type & Full CCG Combinator Studio
window.VisualTreeStudio = (() => {
  let uidCounter = 1;
  const nextId = () => `node-${Date.now()}-${uidCounter++}`;

  // ==================== HPSG AVM DATA MODEL & HELPERS ====================
  function createDefaultAvm(typeName = 'sign', rows = []) {
    return {
      type: typeName,
      tag: '',
      rows: rows.map((r) => ({
        attr: r.attr || 'ATTR',
        valType: r.valType || 'atom', // 'atom' | 'list' | 'avm'
        value: r.value ?? '',
        tag: r.tag || '',
        subAvm: r.subAvm || null
      }))
    };
  }

  function cloneAvm(avm) {
    if (!avm) return createDefaultAvm('sign', []);
    return {
      type: avm.type || '',
      tag: avm.tag || '',
      rows: (avm.rows || []).map((r) => ({
        attr: r.attr,
        valType: r.valType || 'atom',
        value: r.value,
        tag: r.tag || '',
        subAvm: r.subAvm ? cloneAvm(r.subAvm) : null
      }))
    };
  }

  // ==================== RECURSIVE <e,t> SEMANTIC TYPE PARSER & COMPOSER ====================
  function parseSemType(str) {
    if (!str) return null;
    const s = str.replace(/\s+/g, '');
    if (['e', 't', 's', 'v', 'n'].includes(s)) return { kind: 'atom', name: s };
    if (s.startsWith('<') && s.endsWith('>')) {
      const inner = s.slice(1, -1);
      let depth = 0;
      for (let i = 0; i < inner.length; i++) {
        if (inner[i] === '<') depth++;
        else if (inner[i] === '>') depth--;
        else if (inner[i] === ',' && depth === 0) {
          const left = parseSemType(inner.slice(0, i));
          const right = parseSemType(inner.slice(i + 1));
          if (left && right) return { kind: 'func', arg: left, res: right };
        }
      }
    }
    return null;
  }

  function formatSemType(t) {
    if (!t) return '';
    if (t.kind === 'atom') return t.name;
    return `<${formatSemType(t.arg)},${formatSemType(t.res)}>`;
  }

  function semTypesEqual(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === 'atom') return a.name === b.name;
    return semTypesEqual(a.arg, b.arg) && semTypesEqual(a.res, b.res);
  }

  function composeSemanticTypes(leftStr, rightStr, forcedRule = 'AUTO') {
    const L = parseSemType(leftStr);
    const R = parseSemType(rightStr);

    if (L && !R) {
      if (forcedRule === 'PA') return { type: `<e,${formatSemType(L)}>`, rule: 'PA' };
      return { type: formatSemType(L), rule: 'Non-Branching' };
    }
    if (!L || !R) return { type: leftStr || rightStr || '', rule: '' };

    // Functional Application (FA)
    if (L.kind === 'func' && semTypesEqual(L.arg, R)) return { type: formatSemType(L.res), rule: 'FA' };
    if (R.kind === 'func' && semTypesEqual(R.arg, L)) return { type: formatSemType(R.res), rule: 'FA' };

    // Intensional Functional Application (IFA)
    if (L.kind === 'func' && L.arg.kind === 'func' && L.arg.arg.name === 's' && semTypesEqual(L.arg.res, R)) {
      return { type: formatSemType(L.res), rule: 'IFA' };
    }
    if (R.kind === 'func' && R.arg.kind === 'func' && R.arg.arg.name === 's' && semTypesEqual(R.arg.res, L)) {
      return { type: formatSemType(R.res), rule: 'IFA' };
    }

    // Predicate Modification (PM)
    if (semTypesEqual(L, R) && (formatSemType(L) === '<e,t>' || formatSemType(L) === '<s,<e,t>>')) {
      return { type: formatSemType(L), rule: 'PM' };
    }

    // Function Composition (FC)
    if (L.kind === 'func' && R.kind === 'func' && semTypesEqual(L.arg, R.res)) {
      return { type: `<${formatSemType(R.arg)},${formatSemType(L.res)}>`, rule: 'FC' };
    }

    return { type: '#TYPE_MISMATCH', rule: 'ERR' };
  }

  // ==================== RECURSIVE CCG COMBINATORY ENGINE ====================
  function parseCCG(str) {
    if (!str) return null;
    let s = str.trim();
    while (s.startsWith('(') && s.endsWith(')')) {
      let depth = 0;
      let balanced = true;
      for (let i = 0; i < s.length - 1; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') depth--;
        if (depth === 0) { balanced = false; break; }
      }
      if (balanced) s = s.slice(1, -1).trim();
      else break;
    }

    let depth = 0;
    for (let i = s.length - 1; i >= 0; i--) {
      if (s[i] === ')') depth++;
      else if (s[i] === '(') depth--;
      else if (depth === 0 && (s[i] === '/' || s[i] === '\\')) {
        const res = parseCCG(s.slice(0, i));
        const arg = parseCCG(s.slice(i + 1));
        if (res && arg) return { kind: 'slash', slash: s[i], res, arg };
      }
    }
    return { kind: 'atom', name: s };
  }

  function formatCCG(cat, isChild = false) {
    if (!cat) return '';
    if (cat.kind === 'atom') return cat.name;
    const inner = `${formatCCG(cat.res, true)}${cat.slash}${formatCCG(cat.arg, true)}`;
    return isChild ? `(${inner})` : inner;
  }

  function ccgEqual(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === 'atom') return a.name === b.name;
    return a.slash === b.slash && ccgEqual(a.res, b.res) && ccgEqual(a.arg, b.arg);
  }

  function tryGeneralizedForwardComp(X, Y, R, crossed = false, depth = 1) {
    if (depth > 6 || R.kind !== 'slash') return null;
    if (!crossed && R.slash !== '/') return null;
    if (crossed && depth === 1 && R.slash !== '\\') return null;
    if (ccgEqual(Y, R.res)) {
      return {
        cat: { kind: 'slash', slash: R.slash, res: X, arg: R.arg },
        rule: crossed ? (depth > 1 ? `>B×^${depth}` : '>B×') : (depth > 1 ? `>B^${depth}` : '>B')
      };
    }
    const deeper = tryGeneralizedForwardComp(X, Y, R.res, crossed, depth + 1);
    return deeper ? { cat: { kind: 'slash', slash: R.slash, res: deeper.cat, arg: R.arg }, rule: deeper.rule } : null;
  }

  function tryGeneralizedBackwardComp(L, X, Y, crossed = false, depth = 1) {
    if (depth > 6 || L.kind !== 'slash') return null;
    if (!crossed && L.slash !== '\\') return null;
    if (crossed && depth === 1 && L.slash !== '/') return null;
    if (ccgEqual(Y, L.res)) {
      return {
        cat: { kind: 'slash', slash: L.slash, res: X, arg: L.arg },
        rule: crossed ? (depth > 1 ? `<B×^${depth}` : '<B×') : (depth > 1 ? `<B^${depth}` : '<B')
      };
    }
    const deeper = tryGeneralizedBackwardComp(L.res, X, Y, crossed, depth + 1);
    return deeper ? { cat: { kind: 'slash', slash: L.slash, res: deeper.cat, arg: L.arg }, rule: deeper.rule } : null;
  }

  function forwardTypeRaise(catStr, targetResultStr = 'S') {
    const X = parseCCG(catStr);
    const T = parseCCG(targetResultStr);
    if (!X || !T) return catStr;
    return formatCCG({ kind: 'slash', slash: '/', res: T, arg: { kind: 'slash', slash: '\\', res: T, arg: X } });
  }

  function backwardTypeRaise(catStr, targetResultStr = 'S') {
    const X = parseCCG(catStr);
    const T = parseCCG(targetResultStr);
    if (!X || !T) return catStr;
    return formatCCG({ kind: 'slash', slash: '\\', res: T, arg: { kind: 'slash', slash: '/', res: T, arg: X } });
  }

  function combineCCG(leftStr, rightStr) {
    const L = parseCCG(leftStr);
    const R = parseCCG(rightStr);
    if (L && !R) return { category: formatCCG(L), rule: 'Unary' };
    if (!L || !R) return { category: leftStr || rightStr || '', rule: '' };

    if (L.kind === 'slash' && L.slash === '/' && ccgEqual(L.arg, R)) return { category: formatCCG(L.res), rule: '>' };
    if (R.kind === 'slash' && R.slash === '\\' && ccgEqual(R.arg, L)) return { category: formatCCG(R.res), rule: '<' };

    if (
      L.kind === 'slash' && L.slash === '/' && L.res.kind === 'slash' && L.res.slash === '/' &&
      R.kind === 'slash' && R.slash === '/' && ccgEqual(L.arg, R.arg) && ccgEqual(L.res.arg, R.res)
    ) {
      return { category: formatCCG({ kind: 'slash', slash: '/', res: L.res.res, arg: L.arg }), rule: '>S' };
    }
    if (
      R.kind === 'slash' && R.slash === '\\' && R.res.kind === 'slash' && R.res.slash === '\\' &&
      L.kind === 'slash' && L.slash === '\\' && ccgEqual(R.arg, L.arg) && ccgEqual(R.res.arg, L.res)
    ) {
      return { category: formatCCG({ kind: 'slash', slash: '\\', res: R.res.res, arg: R.arg }), rule: '<S' };
    }
    if (
      L.kind === 'slash' && L.slash === '\\' && L.res.kind === 'slash' && L.res.slash === '/' &&
      R.kind === 'slash' && R.slash === '\\' && ccgEqual(L.arg, R.arg) && ccgEqual(L.res.arg, R.res)
    ) {
      return { category: formatCCG({ kind: 'slash', slash: '\\', res: L.res.res, arg: L.arg }), rule: '>S×' };
    }
    if (
      R.kind === 'slash' && R.slash === '/' && R.res.kind === 'slash' && R.res.slash === '\\' &&
      L.kind === 'slash' && L.slash === '/' && ccgEqual(R.arg, L.arg) && ccgEqual(R.res.arg, L.res)
    ) {
      return { category: formatCCG({ kind: 'slash', slash: '/', res: R.res.res, arg: R.arg }), rule: '<S×' };
    }

    if (L.kind === 'slash' && L.slash === '/') {
      const fComp = tryGeneralizedForwardComp(L.res, L.arg, R, false, 1);
      if (fComp) return { category: formatCCG(fComp.cat), rule: fComp.rule };
      const fxComp = tryGeneralizedForwardComp(L.res, L.arg, R, true, 1);
      if (fxComp) return { category: formatCCG(fxComp.cat), rule: fxComp.rule };
    }
    if (R.kind === 'slash' && R.slash === '\\') {
      const bComp = tryGeneralizedBackwardComp(L, R.res, R.arg, false, 1);
      if (bComp) return { category: formatCCG(bComp.cat), rule: bComp.rule };
      const bxComp = tryGeneralizedBackwardComp(L, R.res, R.arg, true, 1);
      if (bxComp) return { category: formatCCG(bxComp.cat), rule: bxComp.rule };
    }

    if (ccgEqual(L, R)) return { category: formatCCG(L), rule: '<&>' };
    return { category: '#CCG_ERR', rule: 'ERR' };
  }

  // ==================== PRESETS (HPSG Trees, HPSG Derivations, HPSG Constraints, <e,t>, CCG) ====================
  const PRESETS = {
    'HPSG Sign Tree (Embedded AVMs + Structure Sharing)': () => ({
      id: nextId(),
      label: 'S (hd-subj-ph)',
      semType: 't',
      ccgCat: 'S',
      rule: 'Head-Subject Schema',
      hpsgRole: 'Mother',
      word: '',
      index: '',
      triangle: false,
      avm: createDefaultAvm('hd-subj-ph', [
        {
          attr: 'SYNSEM|LOC|CAT',
          valType: 'avm',
          subAvm: createDefaultAvm('cat', [
            { attr: 'HEAD', valType: 'atom', value: 'verb[fin]', tag: '1' },
            { attr: 'VAL|SUBJ', valType: 'list', value: '< >' },
            { attr: 'VAL|COMPS', valType: 'list', value: '< >' }
          ])
        }
      ]),
      children: [
        {
          id: nextId(),
          label: 'NP',
          semType: 'e',
          ccgCat: 'NP',
          rule: '',
          hpsgRole: 'Non-Head-Dtr',
          word: 'Kim',
          index: '',
          triangle: false,
          avm: createDefaultAvm('synsem', [
            { attr: 'LOC|CAT|HEAD', valType: 'atom', value: 'noun[nom]', tag: '2' },
            { attr: 'LOC|CONT|INDEX', valType: 'atom', value: 'i' }
          ]),
          children: []
        },
        {
          id: nextId(),
          label: 'VP (hd-comp-ph)',
          semType: '<e,t>',
          ccgCat: 'S\\NP',
          rule: 'Head-Complement Schema',
          hpsgRole: 'Head-Dtr',
          word: '',
          index: '',
          triangle: false,
          avm: createDefaultAvm('hd-comp-ph', [
            {
              attr: 'SYNSEM|LOC|CAT',
              valType: 'avm',
              subAvm: createDefaultAvm('cat', [
                { attr: 'HEAD', valType: 'atom', value: '', tag: '1' },
                { attr: 'VAL|SUBJ', valType: 'list', value: '< [2] NP >' },
                { attr: 'VAL|COMPS', valType: 'list', value: '< >' }
              ])
            }
          ]),
          children: [
            {
              id: nextId(),
              label: 'V',
              semType: '<e,<e,t>>',
              ccgCat: '(S\\NP)/NP',
              rule: '',
              hpsgRole: 'Head-Dtr',
              word: 'sees',
              index: '',
              triangle: false,
              avm: createDefaultAvm('word', [
                { attr: 'HEAD', valType: 'atom', value: 'verb[fin]', tag: '1' },
                { attr: 'VAL|SUBJ', valType: 'list', value: '< [2] NP >' },
                { attr: 'VAL|COMPS', valType: 'list', value: '< [3] NP >' }
              ]),
              children: []
            },
            {
              id: nextId(),
              label: 'NP',
              semType: 'e',
              ccgCat: 'NP',
              rule: '',
              hpsgRole: 'Non-Head-Dtr',
              word: 'Sandy',
              index: '',
              triangle: false,
              avm: createDefaultAvm('synsem', [
                { attr: 'HEAD', valType: 'atom', value: 'noun[acc]', tag: '3' },
                { attr: 'CONT|INDEX', valType: 'atom', value: 'j' }
              ]),
              children: []
            }
          ]
        }
      ]
    }),

    'HPSG Grammatical Constraint (Implicational Principle AVM)': () => ({
      id: nextId(),
      label: 'Head Feature Principle (HFP)',
      semType: '',
      ccgCat: '',
      rule: 'Implicational Constraint (⇒)',
      hpsgRole: 'Constraint',
      word: '',
      index: '',
      triangle: false,
      isConstraintDiagram: true,
      avm: createDefaultAvm('headed-phrase', [
        { attr: 'SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: '', tag: '1' },
        {
          attr: 'HEAD-DTR|SYNSEM|LOC|CAT',
          valType: 'avm',
          subAvm: createDefaultAvm('cat', [
            { attr: 'HEAD', valType: 'atom', value: '', tag: '1' }
          ])
        }
      ]),
      children: [
        {
          id: nextId(),
          label: 'Valence Principle (COMPS)',
          semType: '',
          ccgCat: '',
          rule: 'List Append (⊕)',
          hpsgRole: 'Constraint',
          word: '',
          index: '',
          triangle: false,
          avm: createDefaultAvm('hd-comp-ph', [
            { attr: 'SYNSEM|LOC|CAT|VAL|COMPS', valType: 'list', value: '< >', tag: 'A' },
            { attr: 'HEAD-DTR|SYNSEM|LOC|CAT|VAL|COMPS', valType: 'list', value: '[A] ⊕ < [1] >' },
            { attr: 'NON-HEAD-DTRS', valType: 'list', value: '< [SYNSEM [1]] >' }
          ]),
          children: []
        },
        {
          id: nextId(),
          label: 'Language-Specific Case / Obviation Constraint',
          semType: '',
          ccgCat: '',
          rule: 'Lexical / Phrasal Constraint',
          hpsgRole: 'Constraint',
          word: '',
          index: '',
          triangle: false,
          avm: createDefaultAvm('direct-inverse-v', [
            { attr: 'HEAD|VOICE', valType: 'atom', value: 'inverse' },
            { attr: 'VAL|SUBJ', valType: 'list', value: '< NP[OBV +] >' },
            { attr: 'VAL|COMPS', valType: 'list', value: '< NP[PROX +] >' }
          ]),
          children: []
        }
      ]
    }),

    'Syntax + <e,t> Types (Transitive Clause)': () => ({
      id: nextId(), label: 'TP', semType: 't', ccgCat: 'S', rule: 'FA', hpsgRole: '', word: '', index: '', triangle: false,
      avm: createDefaultAvm('phrase', [{ attr: 'HEAD', valType: 'atom', value: 'verb[fin]' }]),
      children: [
        {
          id: nextId(), label: 'DP', semType: 'e', ccgCat: 'NP', rule: '', hpsgRole: '', word: 'Maria', index: '', triangle: false,
          avm: createDefaultAvm('word', [{ attr: 'HEAD', valType: 'atom', value: 'noun' }]), children: []
        },
        {
          id: nextId(), label: "T'", semType: '<e,t>', ccgCat: 'S\\NP', rule: 'FA', hpsgRole: '', word: '', index: '', triangle: false,
          avm: createDefaultAvm('phrase', [{ attr: 'HEAD', valType: 'atom', value: 'verb' }]),
          children: [
            {
              id: nextId(), label: 'V', semType: '<e,<e,t>>', ccgCat: '(S\\NP)/NP', rule: '', hpsgRole: '', word: 'saw', index: '', triangle: false,
              avm: createDefaultAvm('word', [{ attr: 'HEAD', valType: 'atom', value: 'verb' }]), children: []
            },
            {
              id: nextId(), label: 'DP', semType: 'e', ccgCat: 'NP', rule: '', hpsgRole: '', word: 'Pedro', index: '', triangle: false,
              avm: createDefaultAvm('word', [{ attr: 'HEAD', valType: 'atom', value: 'noun' }]), children: []
            }
          ]
        }
      ]
    }),

    'CCG Type-Raising & Forward Composition (>T, >B)': () => ({
      id: nextId(), label: 'S/NP', semType: '<e,t>', ccgCat: 'S/NP', rule: '>B', hpsgRole: '', word: '', index: '', triangle: false,
      avm: createDefaultAvm('sign', []),
      children: [
        {
          id: nextId(), label: 'S/(S\\NP)', semType: '<<e,t>,t>', ccgCat: 'S/(S\\NP)', rule: '>T', hpsgRole: '', word: '', index: '', triangle: false,
          avm: createDefaultAvm('sign', []),
          children: [
            { id: nextId(), label: 'NP', semType: 'e', ccgCat: 'NP', rule: '', hpsgRole: '', word: 'Alice', index: '', triangle: false, avm: createDefaultAvm('word', []), children: [] }
          ]
        },
        {
          id: nextId(), label: '(S\\NP)/NP', semType: '<e,<e,t>>', ccgCat: '(S\\NP)/NP', rule: '', hpsgRole: '', word: 'admired', index: '', triangle: false, avm: createDefaultAvm('word', []), children: []
        }
      ]
    })
  };

  // ==================== BOTTOM-UP RECOMPUTATION ====================
  function recomputeTreeBottomUp(node, mode) {
    if (!node.children || !node.children.length) return;
    for (const ch of node.children) recomputeTreeBottomUp(ch, mode);

    if (node.children.length === 1) {
      const ch = node.children[0];
      if (mode === 'sem' || mode === 'both') {
        if (node.rule === 'PA' || node.label.startsWith('λ')) {
          const res = composeSemanticTypes(ch.semType, null, 'PA');
          node.semType = res.type;
          node.rule = 'PA';
        } else {
          node.semType = ch.semType;
        }
      }
      if (mode === 'ccg' || mode === 'both') {
        if (node.rule === '>T') node.ccgCat = forwardTypeRaise(ch.ccgCat, 'S');
        else if (node.rule === '<T') node.ccgCat = backwardTypeRaise(ch.ccgCat, 'S');
        else node.ccgCat = ch.ccgCat;
        if (mode === 'ccg') node.label = node.ccgCat;
      }
    } else if (node.children.length >= 2) {
      const L = node.children[0];
      const R = node.children[1];
      if (mode === 'sem' || mode === 'both') {
        const semRes = composeSemanticTypes(L.semType, R.semType);
        node.semType = semRes.type;
        if (mode === 'sem') node.rule = semRes.rule;
      }
      if (mode === 'ccg' || mode === 'both') {
        const ccgRes = combineCCG(L.ccgCat, R.ccgCat);
        node.ccgCat = ccgRes.category;
        if (mode === 'ccg') {
          node.label = ccgRes.category;
          node.rule = ccgRes.rule;
        }
      }
    }
  }

  // ==================== SVG AVM BOX METRICS & RENDERER ====================
  function flattenAvmLines(avm, indent = 0) {
    if (!avm) return [];
    const lines = [];
    const pad = '  '.repeat(indent);
    if (avm.type || avm.tag) {
      lines.push({ kind: 'header', text: `${pad}${avm.tag ? `[${avm.tag}] ` : ''}${avm.type || ''}` });
    }
    for (const r of avm.rows || []) {
      const tagStr = r.tag ? `[${r.tag}] ` : '';
      if (r.valType === 'avm' && r.subAvm) {
        lines.push({ kind: 'row', text: `${pad}${r.attr}: ${tagStr}[${r.subAvm.type || ''}` });
        lines.push(...flattenAvmLines(r.subAvm, indent + 1));
        lines.push({ kind: 'row', text: `${pad}]` });
      } else {
        lines.push({ kind: 'row', text: `${pad}${r.attr}: ${tagStr}${r.value}` });
      }
    }
    return lines;
  }

  function measureNodeBox(n, opts) {
    const showAvm = opts.showAvms && n.avm && ((n.avm.rows && n.avm.rows.length) || n.avm.type);
    if (!showAvm) {
      const w = Math.max(92, (n.label || '').length * 8 + 26);
      const h = opts.showSemTypes && n.semType ? 40 : 28;
      return { w, h, avmLines: [] };
    }
    const avmLines = flattenAvmLines(n.avm);
    const maxChars = Math.max(
      (n.label || '').length + 4,
      ...avmLines.map((l) => l.text.length)
    );
    const w = Math.max(150, maxChars * 6.8 + 28);
    const h = 28 + avmLines.length * 15 + (opts.showSemTypes && n.semType ? 16 : 0);
    return { w, h, avmLines };
  }

  function computeTreeLayout(root, opts) {
    // First pass: measure boxes
    const measureWalk = (n) => {
      n._box = measureNodeBox(n, opts);
      (n.children || []).forEach(measureWalk);
    };
    measureWalk(root);

    // Second pass: compute subtree widths & coordinates
    const computeSubtreeSpan = (n) => {
      if (!n.children || !n.children.length) {
        n._span = Math.max(opts.leafSpacing, n._box.w + 26);
        return n._span;
      }
      const childSum = n.children.reduce((acc, ch) => acc + computeSubtreeSpan(ch), 0);
      n._span = Math.max(n._box.w + 26, childSum);
      return n._span;
    };
    computeSubtreeSpan(root);

    let maxY = 260;
    const placeWalk = (n, leftX, topY) => {
      n._x = leftX + n._span / 2;
      n._y = topY + n._box.h / 2;
      const bottom = topY + n._box.h + (n.word ? 62 : 24);
      if (bottom > maxY) maxY = bottom;

      if (n.children && n.children.length) {
        let curLeft = leftX;
        const nextTop = topY + n._box.h + opts.levelGap;
        for (const ch of n.children) {
          placeWalk(ch, curLeft, nextTop);
          curLeft += ch._span;
        }
      }
    };
    placeWalk(root, 20, 24);

    return { width: Math.max(760, root._span + 60), height: maxY + 30 };
  }

  function renderSvgTree(root, selectedId, opts) {
    const { width, height } = computeTreeLayout(root, opts);
    const edges = [];
    const nodes = [];

    function traverse(n) {
      const isSel = n.id === selectedId;
      const strokeColor = isSel ? '#2563eb' : '#0f172a';
      const fillBg = isSel ? '#eff6ff' : '#ffffff';
      const { w, h, avmLines } = n._box;
      const topY = n._y - h / 2;
      const botY = n._y + h / 2;

      for (const ch of n.children || []) {
        const chTop = ch._y - ch._box.h / 2;
        edges.push(
          `<line x1="${n._x}" y1="${botY}" x2="${ch._x}" y2="${chTop}" stroke="#475569" stroke-width="1.6" />`
        );
        if (ch.hpsgRole) {
          const midX = (n._x + ch._x) / 2;
          const midY = (botY + chTop) / 2;
          edges.push(
            `<text x="${midX + 6}" y="${midY}" font-size="10" font-weight="700" fill="#7c3aed">${escapeXml(ch.hpsgRole)}</text>`
          );
        }
        traverse(ch);
      }

      const mainText = opts.displayMode === 'ccg' ? (n.ccgCat || n.label) : n.label;
      let yCursor = topY + 18;

      const headerSvg = `<text x="${n._x}" y="${yCursor}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">
        ${escapeXml(mainText)}${n.index ? `_${escapeXml(n.index)}` : ''}
      </text>`;
      yCursor += 14;

      let semSvg = '';
      if (opts.showSemTypes && n.semType) {
        semSvg = `<text x="${n._x}" y="${yCursor}" text-anchor="middle" font-size="11" font-family="Consolas,monospace" fill="#1d4ed8">${escapeXml(n.semType)}</text>`;
        yCursor += 14;
      }

      let avmSvg = '';
      if (avmLines.length) {
        const leftBox = n._x - w / 2 + 10;
        const rightBox = n._x + w / 2 - 10;
        avmSvg += `<line x1="${leftBox}" y1="${yCursor - 8}" x2="${rightBox}" y2="${yCursor - 8}" stroke="#cbd5e1" stroke-width="1" />`;
        // Left & right AVM square brackets inside node
        const avmTop = yCursor - 4;
        const avmBot = botY - 6;
        avmSvg += `<path d="M ${leftBox + 4} ${avmTop} L ${leftBox} ${avmTop} L ${leftBox} ${avmBot} L ${leftBox + 4} ${avmBot}" fill="none" stroke="#0f172a" stroke-width="1.4" />`;
        avmSvg += `<path d="M ${rightBox - 4} ${avmTop} L ${rightBox} ${avmTop} L ${rightBox} ${avmBot} L ${rightBox - 4} ${avmBot}" fill="none" stroke="#0f172a" stroke-width="1.4" />`;

        avmLines.forEach((ln, idx) => {
          const ly = avmTop + 12 + idx * 14.5;
          avmSvg += `<text x="${leftBox + 7}" y="${ly}" font-size="10.8" font-family="Consolas,monospace"
            font-style="${ln.kind === 'header' ? 'italic' : 'normal'}"
            font-weight="${ln.kind === 'header' ? '700' : '400'}"
            fill="${ln.kind === 'header' ? '#1e3a8a' : '#0f172a'}">${escapeXml(ln.text)}</text>`;
        });
      }

      const ruleTag =
        opts.showRules && n.rule
          ? `<text x="${n._x + w / 2 + 6}" y="${topY + 14}" text-anchor="start" font-size="10.5" font-weight="700" fill="#047857">[${escapeXml(n.rule)}]</text>`
          : '';

      let leafPart = '';
      if (n.word) {
        if (n.triangle) {
          leafPart = `
            <polygon points="${n._x},${botY + 2} ${n._x - 42},${botY + 32} ${n._x + 42},${botY + 32}" fill="#f1f5f9" stroke="#475569" stroke-width="1.3" />
            <text x="${n._x}" y="${botY + 48}" text-anchor="middle" font-size="13" font-style="italic" fill="#0f172a">${escapeXml(n.word)}</text>
          `;
        } else {
          leafPart = `
            <line x1="${n._x}" y1="${botY}" x2="${n._x}" y2="${botY + 24}" stroke="#64748b" stroke-dasharray="3,2" />
            <text x="${n._x}" y="${botY + 40}" text-anchor="middle" font-size="13.5" font-style="italic" fill="#0f172a">${escapeXml(n.word)}</text>
          `;
        }
      }

      nodes.push(`
        <g class="svg-tree-node" data-nid="${n.id}" style="cursor:pointer;">
          <rect x="${n._x - w / 2}" y="${topY}" width="${w}" height="${h}" rx="6"
                fill="${fillBg}" stroke="${strokeColor}" stroke-width="${isSel ? 2.4 : 1.3}" />
          ${headerSvg}
          ${semSvg}
          ${avmSvg}
          ${ruleTag}
          ${leafPart}
        </g>
      `);
    }

    traverse(root);
    return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;">
      ${edges.join('\n')}
      ${nodes.join('\n')}
    </svg>`;
  }

  function escapeXml(s) {
    return String(s || '').replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>');
  }

  // ==================== LATEX TRANSLATORS (HPSG AVM, FOREST + AVM, QTREE, CCG) ====================
  function escapeTex(s) {
    return String(s || '')
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1')
      .replace(/⊕/g, '\\oplus ');
  }

  function translateAvmToLatex(avm) {
    if (!avm) return '';
    const tagPrefix = avm.tag ? `\\fbox{${escapeTex(avm.tag)}}\\,` : '';
    const typeHeader = avm.type ? `\\multicolumn{2}{l}{\\textit{${escapeTex(avm.type)}}} \\\\\n` : '';
    const rowsTex = (avm.rows || [])
      .map((r) => {
        const attrTex = `\\textsc{${escapeTex(r.attr.toLowerCase())}}`;
        const rTag = r.tag ? `\\fbox{${escapeTex(r.tag)}}\\,` : '';
        if (r.valType === 'avm' && r.subAvm) {
          return `${attrTex} & ${rTag}${translateAvmToLatex(r.subAvm)}`;
        }
        if (r.valType === 'list') {
          const inner = escapeTex(r.value).replace(/^<|^<|>$|>$/g, '').trim();
          return `${attrTex} & ${rTag}\\langle ${inner} \\rangle`;
        }
        return `${attrTex} & ${rTag}${escapeTex(r.value)}`;
      })
      .join(' \\\\\n');

    return `${tagPrefix}\\left[\\begin{array}{ll}\n${typeHeader}${rowsTex}\n\\end{array}\\right]`;
  }

  function translateToForestLatex(root, opts) {
    function walk(n) {
      const lbl = escapeTex(n.label) + (n.index ? `_{${escapeTex(n.index)}}` : '');
      const semLine = opts.showSemTypes && n.semType
        ? ` \\\\ {\\scriptsize\\color{blue}$${n.semType.replace(/</g, '\\langle ').replace(/>/g, '\\rangle ')}$}`
        : '';
      const avmLine = opts.showAvms && n.avm && ((n.avm.rows && n.avm.rows.length) || n.avm.type)
        ? ` \\\\ {\\scriptsize $${translateAvmToLatex(n.avm)}$}`
        : '';
      const ruleLine = opts.showRules && n.rule ? `\\,[{\\scriptsize\\textsc{${escapeTex(n.rule)}}}]` : '';
      const needsBraces = semLine || avmLine;
      const header = needsBraces ? `{${lbl}${ruleLine}${semLine}${avmLine}}, align=center` : `${lbl}${ruleLine}`;

      if (!n.children || !n.children.length) {
        if (n.word) {
          const roofOpt = n.triangle ? ', roof' : '';
          return `[${header} [\\textit{${escapeTex(n.word)}}${roofOpt}]]`;
        }
        return `[${header}]`;
      }
      return `[${header}\n  ${n.children.map(walk).join('\n  ')}\n]`;
    }

    return `% Requires: \\usepackage{forest,xcolor,amsmath,amssymb}\n\\begin{forest}\nfor tree={parent anchor=south, child anchor=north, s sep=16pt, l sep=20pt}\n${walk(root)}\n\\end{forest}`;
  }

  function translateToStandaloneHpsgLatex(root) {
    const blocks = [];
    const collect = (n) => {
      if (n.avm && ((n.avm.rows && n.avm.rows.length) || n.avm.type)) {
        const title = `% ${n.label}${n.rule ? ` [${n.rule}]` : ''}`;
        blocks.push(`${title}\n$$\n${translateAvmToLatex(n.avm)}\n$$`);
      }
      (n.children || []).forEach(collect);
    };
    collect(root);
    return `% Requires: \\usepackage{amsmath,amssymb}\n${blocks.join('\n\n')}`;
  }

  function translateToQtreeLatex(root, opts) {
    function walk(n) {
      const lbl = escapeTex(n.label) + (opts.showSemTypes && n.semType ? ` (${escapeTex(n.semType)})` : '');
      if (!n.children || !n.children.length) {
        if (n.word) {
          return n.triangle ? `[.${lbl} \\qroof{\\textit{${escapeTex(n.word)}}}. ]` : `[.${lbl} \\textit{${escapeTex(n.word)}} ]`;
        }
        return `[.${lbl} ]`;
      }
      return `[.${lbl} ${n.children.map(walk).join(' ')} ]`;
    }
    return `% Requires: \\usepackage{qtree}\n\\Tree ${walk(root)}`;
  }

  function translateToCCGLatex(root) {
    function walk(n) {
      const cat = escapeTex(n.ccgCat || n.label).replace(/\\textbackslash\{\}/g, '\\backslash ');
      if (!n.children || !n.children.length) {
        return `\\infer[\\text{lex}]{${cat}}{\\text{\\textit{${escapeTex(n.word || n.label)}}}}`;
      }
      const rule = escapeTex(n.rule || '>');
      return `\\infer[${rule}]{${cat}}{${n.children.map(walk).join(' & ')}}`;
    }
    return `% Requires: \\usepackage{proof,amsmath}\n$$\n${walk(root)}\n$$`;
  }

  // ==================== TREE MUTATION HELPERS ====================
  function findNodeAndParent(root, targetId, parent = null) {
    if (root.id === targetId) return { node: root, parent };
    for (const ch of root.children || []) {
      const found = findNodeAndParent(ch, targetId, root);
      if (found) return found;
    }
    return null;
  }

  function cloneSubtree(node) {
    return {
      ...node,
      id: nextId(),
      avm: cloneAvm(node.avm),
      children: (node.children || []).map(cloneSubtree)
    };
  }

  // ==================== INTERACTIVE MODAL UI ====================
  function openModal(onInsertLatex) {
    let tree = PRESETS['HPSG Sign Tree (Embedded AVMs + Structure Sharing)']();
    let selectedId = tree.id;

    const opts = {
      displayMode: 'both',      // 'syntax' | 'ccg' | 'both'
      latexFormat: 'forest',    // 'forest' | 'hpsg-avm' | 'qtree' | 'ccg'
      showAvms: true,
      showSemTypes: false,
      showRules: true,
      autoCompute: false,
      levelGap: 48,
      leafSpacing: 150
    };

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:1400px;height:93vh;">
        <div id="topbar" style="background:#0f172a;color:#fff;">
          <strong>Interactive Visual Syntax, HPSG AVM, <e,t> Semantic Type & CCG Derivation Studio</strong>
          <div class="row">
            <select id="vts-preset">
              ${Object.keys(PRESETS).map((k) => `<option>${k}</option>`).join('')}
            </select>
            <button class="btn" id="vts-load-preset">Load Preset</button>
            <button class="btn danger" id="vts-close">Close</button>
          </div>
        </div>

        <!-- Global Customization Ribbon -->
        <div class="row" style="background:#f1f5f9;padding:8px 14px;border-bottom:1px solid #cbd5e1;gap:10px;">
          <label style="font-size:12px;"><strong>Purpose / View:</strong>
            <select id="vts-purpose">
              <option value="hpsg-tree" selected>1. HPSG Sign Tree (Trees + AVMs)</option>
              <option value="hpsg-deriv">2. HPSG Derivation (ID Schemas + Valence)</option>
              <option value="hpsg-const">3. HPSG Grammatical Constraints (AVMs)</option>
              <option value="sem-tree">4. Syntax + <e,t> Semantics</option>
              <option value="ccg-deriv">5. CCG Combinatory Derivation</option>
            </select>
          </label>
          <label style="font-size:12px;"><strong>LaTeX Output:</strong>
            <select id="vts-tex-fmt">
              <option value="forest" selected>forest (Tree + Embedded AVMs / Types)</option>
              <option value="hpsg-avm">Standalone HPSG AVMs (array / constraints)</option>
              <option value="qtree">qtree (Bracketed)</option>
              <option value="ccg">CCG Proof Derivation (\\infer)</option>
            </select>
          </label>
          <label style="font-size:12px;"><input type="checkbox" id="vts-chk-avm" checked /> Show HPSG AVMs</label>
          <label style="font-size:12px;"><input type="checkbox" id="vts-chk-sem" /> Show <e,t></label>
          <label style="font-size:12px;"><input type="checkbox" id="vts-chk-rule" checked /> Show Schemas/Rules</label>
          <label style="font-size:12px;"><input type="checkbox" id="vts-chk-auto" /> Auto-Compose</label>
          <button class="btn secondary" id="vts-recompute-sem">Compose <e,t></button>
          <button class="btn secondary" id="vts-recompute-ccg">Compose CCG</button>
        </div>

        <div style="flex:1;display:grid;grid-template-columns:1.45fr 1.15fr;overflow:hidden;">
          <!-- Left: Direct Interactive SVG Canvas + Generated LaTeX -->
          <div style="display:flex;flex-direction:column;overflow:hidden;border-right:1px solid #cbd5e1;">
            <div style="padding:6px 12px;background:#eff6ff;font-size:12px;color:#1e3a8a;">
              <strong>Direct Interactive Diagram:</strong> Click any node to customize its HPSG AVM (type, attributes, nested sub-AVMs, valence lists, structure-sharing tags <code>[1]</code>), derivation schema, or tree branches.
            </div>
            <div id="vts-canvas-host" style="flex:1;overflow:auto;padding:16px;background:#f8fafc;"></div>
            <div style="padding:10px 14px;background:#0f172a;color:#e2e8f0;border-top:1px solid #334155;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <strong style="font-size:12.5px;">Live Translated LaTeX Output</strong>
                <div class="row">
                  <button class="btn ghost" id="vts-copy-tex">Copy LaTeX</button>
                  <button class="btn" id="vts-insert-tex">Insert into Document / Slide / Notebook</button>
                </div>
              </div>
              <textarea id="vts-tex-out" class="mono" rows="6" style="width:100%;background:#1e293b;color:#a7f3d0;border:1px solid #475569;"></textarea>
            </div>
          </div>

          <!-- Right: Selected Node Inspector + Complete HPSG AVM Editor -->
          <div id="vts-inspector" style="overflow:auto;padding:16px;background:#ffffff;"></div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    modal.querySelector('#vts-close').onclick = () => modal.remove();

    function getCompiledLatex() {
      if (opts.latexFormat === 'hpsg-avm') return translateToStandaloneHpsgLatex(tree);
      if (opts.latexFormat === 'qtree') return translateToQtreeLatex(tree, opts);
      if (opts.latexFormat === 'ccg') return translateToCCGLatex(tree);
      return translateToForestLatex(tree, opts);
    }

    function refreshAll() {
      if (opts.autoCompute) {
        recomputeTreeBottomUp(tree, opts.displayMode === 'ccg' ? 'ccg' : 'sem');
      }

      const canvasHost = modal.querySelector('#vts-canvas-host');
      canvasHost.innerHTML = renderSvgTree(tree, selectedId, opts);
      canvasHost.querySelectorAll('.svg-tree-node').forEach((g) => {
        g.onclick = () => {
          selectedId = g.dataset.nid;
          refreshAll();
        };
      });

      modal.querySelector('#vts-tex-out').value = getCompiledLatex();
      renderNodeInspector();
    }

    // Recursive HTML renderer for editing an HPSG AVM (supports nested AVMs to arbitrary depth)
    function renderAvmEditorHtml(avm, pathPrefix = 'root') {
      if (!avm) return '';
      return `
        <div style="border:1px solid #94a3b8;border-left:4px solid #2563eb;border-radius:6px;padding:8px;margin-top:6px;background:#f8fafc;">
          <div class="row" style="margin-bottom:6px;">
            <input class="avm-type-inp mono" data-path="${pathPrefix}" value="${avm.type || ''}" placeholder="AVM sort/type (e.g. sign, verb, hd-comp-ph)" style="width:185px;font-style:italic;" />
            <input class="avm-tag-inp mono" data-path="${pathPrefix}" value="${avm.tag || ''}" placeholder="Tag [1]" style="width:72px;" />
            <button class="btn ghost avm-add-row" data-path="${pathPrefix}" data-vtype="atom" style="font-size:11.5px;padding:4px 8px;">+ Feature</button>
            <button class="btn ghost avm-add-row" data-path="${pathPrefix}" data-vtype="list" style="font-size:11.5px;padding:4px 8px;">+ List <...></button>
            <button class="btn ghost avm-add-row" data-path="${pathPrefix}" data-vtype="avm" style="font-size:11.5px;padding:4px 8px;">+ Nested AVM</button>
          </div>
          ${(avm.rows || [])
            .map((r, rIdx) => {
              const rowPath = `${pathPrefix}.${rIdx}`;
              return `
              <div style="margin-bottom:6px;padding-left:6px;border-left:1px dashed #cbd5e1;">
                <div class="row" style="gap:6px;">
                  <input class="avm-attr mono" data-rpath="${rowPath}" value="${r.attr}" placeholder="ATTR (e.g. HEAD)" style="width:130px;text-transform:uppercase;" />
                  <input class="avm-rtag mono" data-rpath="${rowPath}" value="${r.tag || ''}" placeholder="Tag [1]" style="width:62px;" />
                  ${
                    r.valType === 'avm'
                      ? `<span class="pill">Nested AVM</span>`
                      : `<input class="avm-val mono" data-rpath="${rowPath}" value="${String(r.value || '').replace(/"/g, '"')}" placeholder="${r.valType === 'list' ? '< [1] NP >' : 'value'}" style="flex:1;" />`
                  }
                  <button class="btn danger avm-del-row" data-path="${pathPrefix}" data-ridx="${rIdx}" style="padding:3px 7px;font-size:11px;">X</button>
                </div>
                ${r.valType === 'avm' && r.subAvm ? renderAvmEditorHtml(r.subAvm, rowPath) : ''}
              </div>`;
            })
            .join('')}
        </div>
      `;
    }

    function resolveAvmByPath(rootAvm, pathStr) {
      if (pathStr === 'root') return rootAvm;
      const parts = pathStr.split('.').slice(1);
      let cur = rootAvm;
      for (const idx of parts) {
        cur = cur.rows[Number(idx)]?.subAvm;
        if (!cur) return null;
      }
      return cur;
    }

    function resolveRowByPath(rootAvm, rpathStr) {
      const parts = rpathStr.split('.').slice(1);
      let cur = rootAvm;
      for (let i = 0; i < parts.length - 1; i++) {
        cur = cur.rows[Number(parts[i])]?.subAvm;
        if (!cur) return null;
      }
      return cur.rows[Number(parts[parts.length - 1])];
    }

    function renderNodeInspector() {
      const found = findNodeAndParent(tree, selectedId) || { node: tree, parent: null };
      const n = found.node;
      const parent = found.parent;
      if (!n.avm) n.avm = createDefaultAvm('sign', []);

      const insp = modal.querySelector('#vts-inspector');
      insp.innerHTML = `
        <h3 style="margin-top:0;">Selected Node & HPSG AVM Inspector</h3>
        <div class="grid-2" style="margin-bottom:8px;">
          <label>Node Label / Constraint Title
            <input id="ni-label" value="${n.label}" />
          </label>
          <label>Lexical Terminal / Phonology
            <input id="ni-word" value="${n.word || ''}" placeholder="e.g., sees, Kim, t_1" />
          </label>
          <label>HPSG Derivation / ID Schema
            <select id="ni-rule">
              ${[
                '',
                'Head-Complement Schema',
                'Head-Subject Schema',
                'Head-Specifier Schema',
                'Head-Adjunct Schema',
                'Head-Filler Schema',
                'Head-Marker Schema',
                'Lexical Rule',
                'Implicational Constraint (⇒)',
                'FA', 'PM', 'PA', 'IFA',
                '>', '<', '>B', '<B', '>B×', '<B×', '>B^2', '>T', '<T', '>S', '<S', '<&>'
              ]
                .map((r) => `<option value="${r}" ${n.rule === r ? 'selected' : ''}>${r || '(None / Leaf)'}</option>`)
                .join('')}
            </select>
          </label>
          <label>Daughter Role in HPSG Tree
            <select id="ni-hrole">
              ${['', 'Head-Dtr', 'Non-Head-Dtr', 'Comp-Dtr', 'Subj-Dtr', 'Adjunct-Dtr', 'Filler-Dtr', 'Constraint']
                .map((hr) => `<option value="${hr}" ${n.hpsgRole === hr ? 'selected' : ''}>${hr || '(Unmarked)'}</option>`)
                .join('')}
            </select>
          </label>
          <label>Semantic Type (<e,t>)
            <input id="ni-sem" class="mono" value="${n.semType || ''}" placeholder="e.g., <e,t>, <<e,t>,t>" />
          </label>
          <label>CCG Slash Category
            <input id="ni-ccg" class="mono" value="${n.ccgCat || ''}" placeholder="e.g., (S\\NP)/NP" />
          </label>
        </div>

        <div class="row" style="margin-bottom:10px;">
          <label style="font-size:12.5px;"><input type="checkbox" id="ni-tri" ${n.triangle ? 'checked' : ''} /> Render Terminal as Triangle / Roof</label>
        </div>

        <div class="row" style="margin-bottom:12px;">
          <button class="btn" id="ni-add-child">+ Add Daughter Node</button>
          <button class="btn secondary" id="ni-wrap-parent">+ Wrap in Mother Projection</button>
          <button class="btn ghost" id="ni-dup-node">Duplicate</button>
          ${parent ? `<button class="btn danger" id="ni-del-node">Delete</button>` : ''}
        </div>

        <hr />
        <div class="row" style="justify-content:space-between;">
          <h4 style="margin:4px 0;">HPSG Attribute-Value Matrix (AVM) Builder</h4>
          <select id="ni-avm-tpl" style="font-size:12px;">
            <option value="">Insert HPSG AVM Template...</option>
            <option value="lex-verb">Transitive Verb Lexical Entry</option>
            <option value="lex-noun">Nominal Sign (HEAD + INDEX)</option>
            <option value="hfp">Head Feature Principle Constraint</option>
            <option value="val-comp">Head-Complement Valence Cancellation</option>
            <option value="obv-const">Obviative / Direct-Inverse Constraint</option>
          </select>
        </div>

        <div id="avm-editor-host">${renderAvmEditorHtml(n.avm, 'root')}</div>
      `;

      insp.querySelector('#ni-label').oninput = (e) => { n.label = e.target.value; refreshAll(); };
      insp.querySelector('#ni-word').oninput = (e) => { n.word = e.target.value; refreshAll(); };
      insp.querySelector('#ni-rule').onchange = (e) => { n.rule = e.target.value; refreshAll(); };
      insp.querySelector('#ni-hrole').onchange = (e) => { n.hpsgRole = e.target.value; refreshAll(); };
      insp.querySelector('#ni-sem').oninput = (e) => { n.semType = e.target.value; refreshAll(); };
      insp.querySelector('#ni-ccg').oninput = (e) => { n.ccgCat = e.target.value; refreshAll(); };
      insp.querySelector('#ni-tri').onchange = (e) => { n.triangle = e.target.checked; refreshAll(); };

      // HPSG AVM Templates
      insp.querySelector('#ni-avm-tpl').onchange = (e) => {
        const v = e.target.value;
        if (!v) return;
        if (v === 'lex-verb') {
          n.avm = createDefaultAvm('word', [
            { attr: 'HEAD', valType: 'atom', value: 'verb[fin]', tag: '1' },
            { attr: 'VAL|SUBJ', valType: 'list', value: '< [2] NP >' },
            { attr: 'VAL|COMPS', valType: 'list', value: '< [3] NP >' }
          ]);
        } else if (v === 'lex-noun') {
          n.avm = createDefaultAvm('word', [
            { attr: 'HEAD', valType: 'atom', value: 'noun[case]', tag: '2' },
            { attr: 'CONT|INDEX', valType: 'atom', value: 'i[3sg]' }
          ]);
        } else if (v === 'hfp') {
          n.avm = createDefaultAvm('headed-phrase', [
            { attr: 'SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: '', tag: '1' },
            { attr: 'HEAD-DTR|SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: '', tag: '1' }
          ]);
        } else if (v === 'val-comp') {
          n.avm = createDefaultAvm('hd-comp-ph', [
            { attr: 'VAL|COMPS', valType: 'list', value: '< >', tag: 'A' },
            { attr: 'HEAD-DTR|VAL|COMPS', valType: 'list', value: '[A] ⊕ < [1] >' },
            { attr: 'NON-HEAD-DTRS', valType: 'list', value: '< [SYNSEM [1]] >' }
          ]);
        } else if (v === 'obv-const') {
          n.avm = createDefaultAvm('inverse-clause', [
            { attr: 'HEAD|DIR', valType: 'atom', value: 'inverse' },
            { attr: 'VAL|SUBJ', valType: 'list', value: '< NP[OBV +] >' },
            { attr: 'VAL|COMPS', valType: 'list', value: '< NP[PROX +] >' }
          ]);
        }
        e.target.value = '';
        refreshAll();
      };

      // Bind AVM Editor Inputs
      insp.querySelectorAll('.avm-type-inp').forEach((inp) => {
        inp.oninput = () => {
          const targetAvm = resolveAvmByPath(n.avm, inp.dataset.path);
          if (targetAvm) { targetAvm.type = inp.value; refreshAll(); }
        };
      });
      insp.querySelectorAll('.avm-tag-inp').forEach((inp) => {
        inp.oninput = () => {
          const targetAvm = resolveAvmByPath(n.avm, inp.dataset.path);
          if (targetAvm) { targetAvm.tag = inp.value; refreshAll(); }
        };
      });
      insp.querySelectorAll('.avm-add-row').forEach((btn) => {
        btn.onclick = () => {
          const targetAvm = resolveAvmByPath(n.avm, btn.dataset.path);
          if (!targetAvm) return;
          const vt = btn.dataset.vtype;
          targetAvm.rows.push({
            attr: vt === 'list' ? 'VAL|COMPS' : vt === 'avm' ? 'CAT' : 'HEAD',
            valType: vt,
            value: vt === 'list' ? '< >' : 'val',
            tag: '',
            subAvm: vt === 'avm' ? createDefaultAvm('cat', [{ attr: 'HEAD', valType: 'atom', value: 'verb' }]) : null
          });
          refreshAll();
        };
      });
      insp.querySelectorAll('.avm-del-row').forEach((btn) => {
        btn.onclick = () => {
          const targetAvm = resolveAvmByPath(n.avm, btn.dataset.path);
          if (targetAvm) {
            targetAvm.rows.splice(Number(btn.dataset.ridx), 1);
            refreshAll();
          }
        };
      });
      insp.querySelectorAll('.avm-attr').forEach((inp) => {
        inp.oninput = () => {
          const row = resolveRowByPath(n.avm, inp.dataset.rpath);
          if (row) { row.attr = inp.value.toUpperCase(); refreshAll(); }
        };
      });
      insp.querySelectorAll('.avm-rtag').forEach((inp) => {
        inp.oninput = () => {
          const row = resolveRowByPath(n.avm, inp.dataset.rpath);
          if (row) { row.tag = inp.value; refreshAll(); }
        };
      });
      insp.querySelectorAll('.avm-val').forEach((inp) => {
        inp.oninput = () => {
          const row = resolveRowByPath(n.avm, inp.dataset.rpath);
          if (row) { row.value = inp.value; refreshAll(); }
        };
      });

      // Tree Structure Buttons
      insp.querySelector('#ni-add-child').onclick = () => {
        if (!n.children) n.children = [];
        const child = {
          id: nextId(),
          label: 'XP',
          semType: 'e',
          ccgCat: 'NP',
          rule: '',
          hpsgRole: 'Non-Head-Dtr',
          word: 'item',
          index: '',
          triangle: false,
          avm: createDefaultAvm('synsem', [{ attr: 'HEAD', valType: 'atom', value: 'noun' }]),
          children: []
        };
        n.children.push(child);
        selectedId = child.id;
        refreshAll();
      };

      insp.querySelector('#ni-wrap-parent').onclick = () => {
        const wrapper = {
          id: nextId(),
          label: 'XP (headed-phrase)',
          semType: n.semType,
          ccgCat: n.ccgCat,
          rule: 'Head-Complement Schema',
          hpsgRole: 'Mother',
          word: '',
          index: '',
          triangle: false,
          avm: cloneAvm(n.avm),
          children: [n]
        };
        if (!parent) tree = wrapper;
        else parent.children[parent.children.findIndex((c) => c.id === n.id)] = wrapper;
        selectedId = wrapper.id;
        refreshAll();
      };

      insp.querySelector('#ni-dup-node').onclick = () => {
        if (!parent) return;
        const copy = cloneSubtree(n);
        parent.children.push(copy);
        selectedId = copy.id;
        refreshAll();
      };

      const delBtn = insp.querySelector('#ni-del-node');
      if (delBtn && parent) {
        delBtn.onclick = () => {
          parent.children = parent.children.filter((c) => c.id !== n.id);
          selectedId = parent.id;
          refreshAll();
        };
      }
    }

    // Ribbon Event Handlers
    modal.querySelector('#vts-purpose').onchange = (e) => {
      const p = e.target.value;
      if (p === 'hpsg-tree' || p === 'hpsg-deriv') {
        opts.showAvms = true;
        opts.showSemTypes = false;
        opts.showRules = true;
        opts.latexFormat = 'forest';
      } else if (p === 'hpsg-const') {
        tree = PRESETS['HPSG Grammatical Constraint (Implicational Principle AVM)']();
        selectedId = tree.id;
        opts.showAvms = true;
        opts.showSemTypes = false;
        opts.latexFormat = 'hpsg-avm';
      } else if (p === 'sem-tree') {
        opts.showAvms = false;
        opts.showSemTypes = true;
        opts.displayMode = 'both';
        opts.latexFormat = 'forest';
      } else if (p === 'ccg-deriv') {
        opts.showAvms = false;
        opts.showSemTypes = false;
        opts.displayMode = 'ccg';
        opts.latexFormat = 'ccg';
      }
      modal.querySelector('#vts-chk-avm').checked = opts.showAvms;
      modal.querySelector('#vts-chk-sem').checked = opts.showSemTypes;
      modal.querySelector('#vts-tex-fmt').value = opts.latexFormat;
      refreshAll();
    };

    modal.querySelector('#vts-load-preset').onclick = () => {
      const pName = modal.querySelector('#vts-preset').value;
      tree = PRESETS[pName]();
      selectedId = tree.id;
      refreshAll();
    };
    modal.querySelector('#vts-tex-fmt').onchange = (e) => { opts.latexFormat = e.target.value; refreshAll(); };
    modal.querySelector('#vts-chk-avm').onchange = (e) => { opts.showAvms = e.target.checked; refreshAll(); };
    modal.querySelector('#vts-chk-sem').onchange = (e) => { opts.showSemTypes = e.target.checked; refreshAll(); };
    modal.querySelector('#vts-chk-rule').onchange = (e) => { opts.showRules = e.target.checked; refreshAll(); };
    modal.querySelector('#vts-chk-auto').onchange = (e) => { opts.autoCompute = e.target.checked; refreshAll(); };

    modal.querySelector('#vts-recompute-sem').onclick = () => {
      recomputeTreeBottomUp(tree, 'sem');
      refreshAll();
    };
    modal.querySelector('#vts-recompute-ccg').onclick = () => {
      recomputeTreeBottomUp(tree, 'ccg');
      refreshAll();
    };

    modal.querySelector('#vts-copy-tex').onclick = () => {
      navigator.clipboard?.writeText(modal.querySelector('#vts-tex-out').value);
    };
    modal.querySelector('#vts-insert-tex').onclick = () => {
      if (onInsertLatex) onInsertLatex(modal.querySelector('#vts-tex-out').value);
      modal.remove();
    };

    refreshAll();
  }

  return {
    openModal,
    parseSemType,
    composeSemanticTypes,
    parseCCG,
    combineCCG,
    forwardTypeRaise,
    backwardTypeRaise,
    translateAvmToLatex
  };
})();