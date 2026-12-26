// web/app/visual_tree_studio.js
// Backward-Compatible Facade & Adapter for the 7-Formalism Visual Syntax Creator.
// Delegates interactive UI to window.VisualSyntaxStudio while preserving:
//   - All legacy public APIs: openModal, parseSemType, composeSemanticTypes,
//     parseCCG, combineCCG, forwardTypeRaise, backwardTypeRaise, translateAvmToLatex
//   - TypeTheoryEngine bidirectional LaTeX <-> Python translation hooks
//     (translateTypeTheoryToLatex, translateTypeTheoryToPython, parseTypeTheoryFromText,
//     composeTypeJudgments) so all existing callers continue working without breakage.

window.VisualTreeStudio = (() => {
  // ==================== TYPE THEORY ENGINE BRIDGE (BIDIRECTIONAL LATEX <-> PYTHON) ====================

  function getTT() {
    if (window.TypeTheoryEngine) return window.TypeTheoryEngine;
    return {
      TYPE_TEMPLATES: {
        pi_dep: {
          label: 'Dependent Product (Pi: (x : A) -> B(x))',
          context: 'x : A',
          term: 'lam x => f(x)',
          typeExpr: 'Pi(x : A). B(x)'
        },
        sigma_dep: {
          label: 'Dependent Pair / Sigma ((x : A) * B(x))',
          context: 'A : Type, B : A -> Type',
          term: 'pair(a, b)',
          typeExpr: 'Sigma(x : A). B(x)'
        },
        id_path: {
          label: 'Identity / Path Type (Id_A(a, b) & refl)',
          context: 'a : A, b : A',
          term: 'refl(a)',
          typeExpr: 'Id(A, a, b)'
        },
        j_elim: {
          label: 'Path Induction / J-Eliminator',
          context: 'C : (x : A) -> (y : A) -> Id(A, x, y) -> Type',
          term: 'J(C, c_refl, a, b, p)',
          typeExpr: 'C(a, b, p)'
        }
      },
      toLatex: (spec = {}) => {
        const ctx = String(spec.context || 'Γ').trim();
        const term = String(spec.term || 't').trim();
        const typ = String(spec.typeExpr || 'T').trim();
        const typTex = typ
          .replace(/\bPi\s*\(\s*([^:)]+)\s*:\s*([^)]+)\s*\)\s*\.?\s*(.+)$/i, '\\prod_{($1 : $2)} $3')
          .replace(/\bSigma\s*\(\s*([^:)]+)\s*:\s*([^)]+)\s*\)\s*\.?\s*(.+)$/i, '\\sum_{($1 : $2)} $3')
          .replace(/\bId\s*\(\s*([^,]+),\s*([^,]+),\s*([^)]+)\s*\)/i, '\\mathrm{Id}_{$1}($2, $3)')
          .replace(/\bType_(\d+)\b/g, '\\mathcal{U}_{$1}')
          .replace(/\bType\b/g, '\\mathcal{U}')
          .replace(/->/g, '\\to ');
        const termTex = term
          .replace(/\blam\s+([a-zA-Z0-9_]+)\s*=>\s*(.+)$/i, '\\lambda $1.\\, $2')
          .replace(/\brefl\s*\(\s*([^)]+)\s*\)/i, '\\mathrm{refl}_{$1}')
          .replace(/\bfst\s*\(\s*([^)]+)\s*\)/i, '\\pi_1($1)')
          .replace(/\bsnd\s*\(\s*([^)]+)\s*\)/i, '\\pi_2($1)');
        return `${ctx} \\vdash ${termTex} : ${typTex}`;
      },
      toPython: (spec = {}) => {
        const ctx = String(spec.context || 'Gamma').trim();
        const term = String(spec.term || 't').trim();
        const typ = String(spec.typeExpr || 'T').trim();
        return `# Bidirectional Mathematical Type Theory Model (Python)\n# Context: ${ctx}\n# Judgment: (${term}) : (${typ})\n\nfrom dataclasses import dataclass\nfrom typing import Any, Callable\n\n@dataclass(frozen=True)\nclass PiType:\n    var_name: str\n    domain: Any\n    codomain_fn: Callable[[Any], Any]\n\n@dataclass(frozen=True)\nclass SigmaType:\n    var_name: str\n    fst_type: Any\n    snd_type_fn: Callable[[Any], Any]\n\n@dataclass(frozen=True)\nclass IdType:\n    carrier: Any\n    lhs: Any\n    rhs: Any\n\nSPEC = {\n    "context": ${JSON.stringify(ctx)},\n    "term": ${JSON.stringify(term)},\n    "typeExpr": ${JSON.stringify(typ)},\n}\n`;
      },
      parseFromLatexOrPython: (rawText, fallback = {}) => {
        const txt = String(rawText || '').trim();
        if (!txt) return { ...fallback };
        const turnstileMatch = txt.match(/(.+?)\\vdash\s*(.+?)\s*:\s*(.+)$/);
        if (turnstileMatch) {
          const context = turnstileMatch[1].replace(/^\$+|\$+$/g, '').trim();
          const term = turnstileMatch[2]
            .replace(/\\lambda\s+([a-zA-Z0-9_]+)\.\s*\\?,?\s*/g, 'lam $1 => ')
            .replace(/\\mathrm\{refl\}_\{([^}]+)\}/g, 'refl($1)')
            .replace(/\\pi_1\(([^)]+)\)/g, 'fst($1)')
            .replace(/\\pi_2\(([^)]+)\)/g, 'snd($1)')
            .trim();
          const typeExpr = turnstileMatch[3]
            .replace(/\\prod_\{\(([^:]+)\s*:\s*([^)]+)\)\}\s*/g, 'Pi($1 : $2). ')
            .replace(/\\sum_\{\(([^:]+)\s*:\s*([^)]+)\)\}\s*/g, 'Sigma($1 : $2). ')
            .replace(/\\mathrm\{Id\}_\{([^}]+)\}\(([^,]+),\s*([^)]+)\)/g, 'Id($1, $2, $3)')
            .replace(/\\mathcal\{U\}_\{(\d+)\}/g, 'Type_$1')
            .replace(/\\mathcal\{U\}/g, 'Type')
            .replace(/\\to/g, '->')
            .replace(/\$+$/g, '')
            .trim();
          return { context, term, typeExpr };
        }
        const ctxPy = txt.match(/"context"\s*:\s*"([^"]*)"/);
        const termPy = txt.match(/"term"\s*:\s*"([^"]*)"/);
        const typPy = txt.match(/"typeExpr"\s*:\s*"([^"]*)"/);
        if (ctxPy || termPy || typPy) {
          return {
            context: ctxPy ? ctxPy[1] : (fallback.context || 'Γ'),
            term: termPy ? termPy[1] : (fallback.term || 't'),
            typeExpr: typPy ? typPy[1] : (fallback.typeExpr || 'T')
          };
        }
        return { ...fallback };
      },
      composeTypeJudgments: (leftSpec, rightSpec) => {
        const rType = String(rightSpec?.typeExpr || '').trim();
        const lType = String(leftSpec?.typeExpr || '').trim();
        const arrowMatch = rType.match(/^([^-\s]+)\s*->\s*(.+)$/) || lType.match(/^([^-\s]+)\s*->\s*(.+)$/);
        const composedType = arrowMatch ? arrowMatch[2].trim() : `Sigma(x : ${lType || 'A'}). ${rType || 'B'}`;
        return {
          context: leftSpec?.context || rightSpec?.context || 'Γ',
          term: `app(${leftSpec?.term || 'f'}, ${rightSpec?.term || 'x'})`,
          typeExpr: composedType
        };
      }
    };
  }

  function translateTypeTheoryToLatex(specOrDoc) {
    const tt = getTT();
    if (!specOrDoc) return '';
    if (Array.isArray(specOrDoc.nodes)) {
      return specOrDoc.nodes
        .filter((n) => n.typeTheory)
        .map((n) => `% Node: ${n.label}${n.rule ? ` [${n.rule}]` : ''}\n$$\n${tt.toLatex(n.typeTheory)}\n$$`)
        .join('\n\n');
    }
    return tt.toLatex(specOrDoc);
  }

  function translateTypeTheoryToPython(specOrDoc, selectedNode = null) {
    const tt = getTT();
    if (!specOrDoc) return tt.toPython({});
    if (Array.isArray(specOrDoc.nodes)) {
      const active = selectedNode?.typeTheory || specOrDoc.nodes.find((n) => n.typeTheory)?.typeTheory || {};
      const summary = specOrDoc.nodes.map((n) => ({
        label: n.label,
        rule: n.rule || '',
        typeTheory: n.typeTheory || null
      }));
      return `${tt.toPython(active)}\nTREE_TYPE_JUDGMENTS = ${JSON.stringify(summary, null, 2)}\n`;
    }
    return tt.toPython(specOrDoc);
  }

  function parseTypeTheoryFromText(rawText, fallback = {}) {
    return getTT().parseFromLatexOrPython(rawText, fallback);
  }

  function composeTypeJudgments(leftSpec, rightSpec) {
    return getTT().composeTypeJudgments(leftSpec, rightSpec);
  }

  // ==================== RECURSIVE <e,t> SEMANTIC TYPE PARSER & COMPOSER ====================

  function parseSemType(str) {
    if (!str) return null;
    const s = String(str).replace(/\s+/g, '');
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

    if (L.kind === 'func' && semTypesEqual(L.arg, R)) return { type: formatSemType(L.res), rule: 'FA' };
    if (R.kind === 'func' && semTypesEqual(R.arg, L)) return { type: formatSemType(R.res), rule: 'FA' };

    if (L.kind === 'func' && L.arg.kind === 'func' && L.arg.arg.name === 's' && semTypesEqual(L.arg.res, R)) {
      return { type: formatSemType(L.res), rule: 'IFA' };
    }
    if (R.kind === 'func' && R.arg.kind === 'func' && R.arg.arg.name === 's' && semTypesEqual(R.arg.res, L)) {
      return { type: formatSemType(R.res), rule: 'IFA' };
    }

    if (semTypesEqual(L, R) && (formatSemType(L) === '<e,t>' || formatSemType(L) === '<s,<e,t>>')) {
      return { type: formatSemType(L), rule: 'PM' };
    }

    if (L.kind === 'func' && R.kind === 'func' && semTypesEqual(L.arg, R.res)) {
      return { type: `<${formatSemType(R.arg)},${formatSemType(L.res)}>`, rule: 'FC' };
    }

    return { type: '#TYPE_MISMATCH', rule: 'ERR' };
  }

  // ==================== RECURSIVE CCG COMBINATORY ENGINE ====================

  function parseCCG(str) {
    if (!str) return null;
    let s = String(str).trim();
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

  // ==================== HPSG AVM LATEX ADAPTER ====================

  function translateAvmToLatex(avm, style = 'array') {
    if (!avm) return '';
    if (window.SyntaxLatexExporter?.compileAvmBody) {
      return window.SyntaxLatexExporter.compileAvmBody(avm, style, 0);
    }
    const escTex = (s) =>
      String(s || '')
        .replace(/\\/g, '\\textbackslash{}')
        .replace(/([&%$#_{}])/g, '\\$1')
        .replace(/⊕/g, '\\oplus ');
    const tagPrefix = avm.tag ? `\\fbox{${escTex(avm.tag)}}\\,` : '';
    const typeHeader = avm.type ? `\\multicolumn{2}{l}{\\textit{${escTex(avm.type)}}} \\\\\n` : '';
    const rowsTex = (avm.rows || [])
      .map((r) => {
        const attrTex = `\\textsc{${escTex(String(r.attr || '').toLowerCase())}}`;
        const rTag = r.tag ? `\\fbox{${escTex(r.tag)}}\\,` : '';
        if (r.valType === 'avm' && r.subAvm) {
          return `${attrTex} & ${rTag}${translateAvmToLatex(r.subAvm, style)}`;
        }
        if (r.valType === 'list') {
          const inner = escTex(r.value).replace(/^<|>$/g, '').trim();
          return `${attrTex} & ${rTag}\\langle ${inner} \\rangle`;
        }
        return `${attrTex} & ${rTag}${escTex(r.value)}`;
      })
      .join(' \\\\\n');
    return `${tagPrefix}\\left[\\begin{array}{ll}\n${typeHeader}${rowsTex}\n\\end{array}\\right]`;
  }

  // ==================== FACADE: DELEGATE openModal TO VisualSyntaxStudio ====================

  /**
   * Backward-compatible modal opener.
   * Accepts either:
   *   - legacy signature: openModal(onInsertLatexFn)
   *   - options object:   openModal({ onInsertLatex, initialFormalism, initialDoc, legacyTree, workspaceType, scopeKey, targetObject, parser, ... })
   */
  function openModal(onInsertLatexOrOpts) {
    const opts =
      typeof onInsertLatexOrOpts === 'function'
        ? { onInsertLatex: onInsertLatexOrOpts }
        : { ...(onInsertLatexOrOpts || {}) };

    // Auto-migrate legacy VisualTreeStudio tree JSON if supplied
    if (opts.legacyTree && !opts.initialDoc && window.VisualSyntaxSchema?.migrateFromLegacyTree) {
      opts.initialDoc = window.VisualSyntaxSchema.migrateFromLegacyTree(opts.legacyTree, {
        formalism: opts.initialFormalism,
        scopeKey: opts.scopeKey
      });
    }

    if (window.VisualSyntaxStudio?.openModal) {
      return window.VisualSyntaxStudio.openModal({
        workspaceType: opts.workspaceType || 'research',
        scopeKey: opts.scopeKey || '',
        targetObject: opts.targetObject || null,
        parser: opts.parser || null,
        initialFormalism: opts.initialFormalism || 'hpsg',
        initialDoc: opts.initialDoc || null,
        onInsertLatex: opts.onInsertLatex || null,
        onConstraintCompiled: opts.onConstraintCompiled || null,
        onSave: opts.onSave || null
      });
    }

    console.warn('VisualSyntaxStudio is not loaded; cannot open Visual Syntax modal.');
    return null;
  }

  return {
    openModal,
    parseSemType,
    composeSemanticTypes,
    parseCCG,
    combineCCG,
    forwardTypeRaise,
    backwardTypeRaise,
    translateAvmToLatex,
    // TypeTheoryEngine bidirectional LaTeX <-> Python hooks
    getTypeTheoryEngine: getTT,
    translateTypeTheoryToLatex,
    translateTypeTheoryToPython,
    parseTypeTheoryFromText,
    composeTypeJudgments
  };
})();