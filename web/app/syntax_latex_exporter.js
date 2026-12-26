// web/app/syntax_latex_exporter.js
// Pure-JS LaTeX Compiler for the 7-Formalism Visual Syntax Creator.
// Converts any VisualSyntaxSchema SyntaxDocument into copyable LaTeX snippets
// or complete standalone .tex documents:
//   - toForestLatex(doc, opts)      : MP/PSG + RRG with movement, agree, binding & operator TikZ overlays
//   - toAvmLatex(doc, opts)         : HPSG (langsci-avm / avm / array) + optional forest wrapper
//   - toCcgProofLatex(doc, opts)    : CCG proof-trees (ebproof / bussproofs / proof)
//   - toPregroupLatex(doc, opts)    : Pregroup algebraic under-link contraction diagrams (tikz)
//   - toMontagueLatex(doc, opts)    : Montague <e,t> & lambda derivations (ebproof / forest)
//   - toCxgBoxLatex(doc, opts)      : Construction Grammar form-meaning boxes (tcolorbox + tikz)
//   - toInterlinearLatex(doc, opts) : Leipzig fusional morphology interlinear glosses (expex / gb4e)

window.SyntaxLatexExporter = (() => {
  function escTex(str) {
    return String(str ?? '')
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/\^/g, '\\textasciicircum{}')
      .replace(/⊕/g, '$\\oplus$')
      .replace(/→/g, '$\\rightarrow$')
      .replace(/↔/g, '$\\leftrightarrow$')
      .replace(/λ/g, '$\\lambda$')
      .replace(/∀/g, '$\\forall$')
      .replace(/∃/g, '$\\exists$')
      .replace(/π/g, '$\\pi$');
  }

  function escMath(str) {
    return String(str ?? '')
      .replace(/</g, '\\langle ')
      .replace(/>/g, '\\rangle ')
      .replace(/λ/g, '\\lambda ')
      .replace(/∀/g, '\\forall ')
      .replace(/∃/g, '\\exists ')
      .replace(/→/g, '\\rightarrow ')
      .replace(/↔/g, '\\leftrightarrow ')
      .replace(/∧/g, '\\land ')
      .replace(/∨/g, '\\lor ')
      .replace(/¬/g, '\\neg ')
      .replace(/⊕/g, '\\oplus ')
      .replace(/π/g, '\\pi ');
  }

  function safeNodeId(id) {
    return 'n' + String(id || 'x').replace(/[^a-zA-Z0-9]/g, '');
  }

  function buildTreeContext(doc) {
    const nodeMap = new Map((doc?.nodes || []).map((n) => [n.id, n]));
    const childrenMap = new Map();
    const hasParent = new Set();

    for (const n of doc?.nodes || []) childrenMap.set(n.id, []);
    for (const e of doc?.edges || []) {
      if (e.type !== 'dominance') continue;
      if (nodeMap.has(e.from) && nodeMap.has(e.to)) {
        childrenMap.get(e.from).push({ node: nodeMap.get(e.to), edge: e });
        hasParent.add(e.to);
      }
    }

    let root = doc?.rootId && nodeMap.has(doc.rootId) ? nodeMap.get(doc.rootId) : null;
    if (!root) {
      root = (doc?.nodes || []).find((n) => !hasParent.has(n.id)) || doc?.nodes?.[0] || null;
    }
    return { nodeMap, childrenMap, root };
  }

  function formatFusionalGlossTex(glossStr) {
    // Converts Leipzig uppercase feature tags (e.g. see.1SG.ERG.PST) into \textsc{...}
    return String(glossStr || '')
      .split(/([.-])/)
      .map((part) => {
        if (part === '.' || part === '-') return part;
        if (/^[0-9]*[A-Z]{2,}[0-9A-Z]*$/.test(part)) {
          return `\\textsc{${part.toLowerCase()}}`;
        }
        return escTex(part);
      })
      .join('');
  }

  function wrapStandaloneDocument(body, packages = [], title = '') {
    const uniquePkgs = [...new Set(packages.filter(Boolean))];
    const pkgLines = uniquePkgs.map((p) => `\\usepackage{${p}}`).join('\n');
    const titleComment = title ? `% ${String(title).replace(/\n/g, ' ')}\n` : '';
    return `${titleComment}\\documentclass[11pt]{article}\n\\usepackage[utf8]{inputenc}\n${pkgLines}\n\\begin{document}\n\n${body}\n\n\\end{document}\n`;
  }

  // ==================== 1. HPSG AVM COMPILER ====================

  function compileAvmBody(avm, style = 'langsci-avm', indent = 0) {
    if (!avm) return '';
    const pad = '  '.repeat(indent);
    const tagStr = avm.tag ? (style === 'langsci-avm' ? `@${escTex(avm.tag)} ` : `\\fbox{${escTex(avm.tag)}}\\,`) : '';

    if (style === 'langsci-avm') {
      const typeHdr = avm.type ? `\\type{${escTex(avm.type)}} ` : '';
      const rows = (avm.rows || [])
        .map((r) => {
          const rTag = r.tag ? `@${escTex(r.tag)} ` : '';
          if (r.valType === 'avm' && r.subAvm) {
            return `${pad}  ${escTex(r.attr)} & ${rTag}${compileAvmBody(r.subAvm, style, indent + 1)}`;
          }
          if (r.valType === 'list') {
            const inner = escTex(r.value).replace(/^<|>$/g, '').trim();
            return `${pad}  ${escTex(r.attr)} & ${rTag}\\< ${inner} \\>`;
          }
          return `${pad}  ${escTex(r.attr)} & ${rTag}${escTex(r.value)}`;
        })
        .join(' \\\\\n');
      return `${tagStr}[${typeHdr}\n${rows}\n${pad}]`;
    }

    if (style === 'avm') {
      const typeHdr = avm.type ? `\\textit{${escTex(avm.type)}} \\\\\n` : '';
      const rows = (avm.rows || [])
        .map((r) => {
          const rTag = r.tag ? `\\@{\\text{${escTex(r.tag)}}} ` : '';
          if (r.valType === 'avm' && r.subAvm) {
            return `${pad}  ${escTex(r.attr)} & ${rTag}${compileAvmBody(r.subAvm, style, indent + 1)}`;
          }
          if (r.valType === 'list') {
            const inner = escTex(r.value).replace(/^<|>$/g, '').trim();
            return `${pad}  ${escTex(r.attr)} & ${rTag}$\\langle$ ${inner} $\\rangle$`;
          }
          return `${pad}  ${escTex(r.attr)} & ${rTag}${escTex(r.value)}`;
        })
        .join(' \\\\\n');
      return `${tagStr}\\[ ${typeHdr}${rows} \\]`;
    }

    // Standard amsmath array fallback (works everywhere without extra .sty files)
    const typeHdr = avm.type ? `${pad}  \\multicolumn{2}{l}{\\textit{${escTex(avm.type)}}} \\\\\n` : '';
    const rows = (avm.rows || [])
      .map((r) => {
        const attrTex = `\\textsc{${escTex(r.attr.toLowerCase())}}`;
        const rTag = r.tag ? `\\fbox{${escTex(r.tag)}}\\,` : '';
        if (r.valType === 'avm' && r.subAvm) {
          return `${pad}  ${attrTex} & ${rTag}${compileAvmBody(r.subAvm, 'array', indent + 1)}`;
        }
        if (r.valType === 'list') {
          const inner = escTex(r.value).replace(/^<|>$/g, '').trim();
          return `${pad}  ${attrTex} & ${rTag}\\langle ${inner} \\rangle`;
        }
        return `${pad}  ${attrTex} & ${rTag}${escTex(r.value)}`;
      })
      .join(' \\\\\n');
    return `${tagStr}\\left[\\begin{array}{ll}\n${typeHdr}${rows}\n${pad}\\end{array}\\right]`;
  }

  function toAvmLatex(doc, opts = {}) {
    const style = opts.avmPackage || 'langsci-avm'; // 'langsci-avm' | 'avm' | 'array'
    const wrapForest = Boolean(opts.wrapForest);
    const pkgs = ['amsmath', 'amssymb'];
    if (style === 'langsci-avm') pkgs.push('langsci-avm');
    else if (style === 'avm') pkgs.push('avm');
    if (wrapForest) pkgs.push('forest');

    let body = '';
    if (wrapForest) {
      body = toForestLatex(doc, { ...opts, showAvms: true, avmPackage: style, standalone: false });
    } else {
      const blocks = (doc?.nodes || [])
        .filter((n) => n.avm && (n.avm.type || (n.avm.rows && n.avm.rows.length)))
        .map((n) => {
          const header = `% ${n.label}${n.rule ? ` [${n.rule}]` : ''}`;
          const avmCode = compileAvmBody(n.avm, style, 0);
          if (style === 'langsci-avm') return `${header}\n\\avm{\n${avmCode}\n}`;
          if (style === 'avm') return `${header}\n\\begin{avm}\n${avmCode}\n\\end{avm}`;
          return `${header}\n\\[\n${avmCode}\n\\]`;
        });
      body = blocks.join('\n\n') || '% No HPSG AVMs present in document.';
    }

    const headerComment = `% Requires: \\usepackage{${pkgs.join(',')}}\n`;
    return opts.standalone ? wrapStandaloneDocument(body, pkgs, doc?.title) : `${headerComment}${body}`;
  }

  // ==================== 2. FOREST LATEX (MP/PSG + RRG + HPSG TREES) ====================

  function toForestLatex(doc, opts = {}) {
    const { childrenMap, root } = buildTreeContext(doc);
    const formalism = doc?.formalism || 'mp';
    const showAvms = opts.showAvms ?? formalism === 'hpsg';
    const avmPkg = opts.avmPackage || 'array';
    const pkgs = ['forest', 'tikz', 'amsmath', 'amssymb', 'xcolor'];
    if (doc?.nodes?.some((n) => n.isCopy)) pkgs.push('ulem');
    if (showAvms && avmPkg === 'langsci-avm') pkgs.push('langsci-avm');

    if (!root) {
      const empty = '% Empty syntax tree.';
      return opts.standalone ? wrapStandaloneDocument(empty, pkgs, doc?.title) : empty;
    }

    const visited = new Set();
    function walk(n, depth = 0) {
      if (visited.has(n.id)) return '';
      visited.add(n.id);
      const pad = '  '.repeat(depth);

      let lbl = escTex(n.label);
      if (n.isCopy) lbl = `\\sout{${lbl}}`;
      if (n.index) lbl += `$_{${escTex(n.index)}}$`;

      const lines = [lbl];
      if (n.features?.length) {
        lines.push(`{\\scriptsize\\texttt{${escTex(n.features.join(' '))}}}`);
      }
      if (formalism === 'rrg' && n.rrg?.macrorole && n.rrg.macrorole !== 'NONE') {
        lines.push(`{\\scriptsize\\textsc{${escTex(n.rrg.macrorole.toLowerCase())}}}`);
      }
      if (formalism === 'montague' && n.montagueSpec?.semType) {
        lines.push(`{\\scriptsize\\color{blue}$${escMath(n.montagueSpec.semType)}$}`);
      }
      if (showAvms && n.avm && (n.avm.type || n.avm.rows?.length)) {
        const avmTex = compileAvmBody(n.avm, avmPkg === 'langsci-avm' ? 'langsci-avm' : 'array', 0);
        lines.push(avmPkg === 'langsci-avm' ? `{\\scriptsize\\avm{${avmTex}}}` : `{\\scriptsize $${avmTex}$}`);
      }

      const content = lines.length > 1 ? `{${lines.join(' \\\\ ')}}` : lines[0];
      const nodeOpts = [`name=${safeNodeId(n.id)}`];
      if (lines.length > 1) nodeOpts.push('align=center');

      const kids = (childrenMap.get(n.id) || []).filter((k) => k.node.rrg?.projection !== 'operator');
      if (!kids.length) {
        if (n.word) {
          const wTex = n.isCopy ? `\\sout{\\textit{${escTex(n.word)}}}` : `\\textit{${escTex(n.word)}}`;
          const roof = n.triangle ? ', roof' : '';
          const glossLine =
            opts.includeFusional && n.fusionalMorphology?.gloss
              ? ` \\\\ {\\scriptsize ${formatFusionalGlossTex(n.fusionalMorphology.gloss)}}`
              : '';
          const leafContent = glossLine ? `{${wTex}${glossLine}}, align=center` : wTex;
          return `${pad}[${content}, ${nodeOpts.join(', ')} [${leafContent}${roof}]]`;
        }
        return `${pad}[${content}, ${nodeOpts.join(', ')}]`;
      }

      const childStrs = kids.map((k) => walk(k.node, depth + 1)).filter(Boolean).join('\n');
      return `${pad}[${content}, ${nodeOpts.join(', ')}\n${childStrs}\n${pad}]`;
    }

    // TikZ overlays for movement, agree, binding, slash-percolation, operator-link
    const overlays = [];
    const operatorNodes = (doc?.nodes || []).filter((n) => n.rrg?.projection === 'operator');
    operatorNodes.forEach((op, idx) => {
      const link = (doc?.edges || []).find((e) => e.type === 'operator-link' && (e.from === op.id || e.to === op.id));
      const targetId = link ? (link.from === op.id ? link.to : link.from) : root.id;
      const yShift = -(2.0 + idx * 0.75);
      overlays.push(
        `  \\node[draw, rounded corners, fill=blue!5, font=\\scriptsize] (${safeNodeId(op.id)}) at ([yshift=${yShift}cm]${safeNodeId(targetId)}.south) {${escTex(op.label)}};`
      );
    });

    for (const e of doc?.edges || []) {
      if (e.type === 'dominance' || e.type === 'pregroup-cup') continue;
      const fromId = safeNodeId(e.from);
      const toId = safeNodeId(e.to);
      const lbl = e.label ? ` node[midway, fill=white, font=\\scriptsize] {${escTex(e.label)}}` : '';
      if (e.type === 'movement') {
        overlays.push(`  \\draw[->, thick, red, bend left=35] (${fromId}.south) to${lbl} (${toId}.south);`);
      } else if (e.type === 'agree') {
        overlays.push(`  \\draw[->, dashed, orange!80!black, bend right=25] (${fromId}) to${lbl} (${toId});`);
      } else if (e.type === 'binding') {
        overlays.push(`  \\draw[<->, dotted, teal, thick, bend left=30] (${fromId}) to${lbl} (${toId});`);
      } else if (e.type === 'slash-percolation') {
        overlays.push(`  \\draw[->, dashed, violet, thick, bend right=35] (${fromId}) to${lbl} (${toId});`);
      } else if (e.type === 'operator-link') {
        overlays.push(`  \\draw[->, dashed, cyan!70!black] (${fromId}) --${lbl} (${toId});`);
      } else if (e.type === 'lambda-bind') {
        overlays.push(`  \\draw[->, dotted, blue!70!black, bend right=30] (${fromId}) to${lbl} (${toId});`);
      }
    }

    const body = `\\begin{forest}\nfor tree={parent anchor=south, child anchor=north, s sep=16pt, l sep=20pt}\n${walk(root, 0)}\n${overlays.join('\n')}\n\\end{forest}`;
    const headerComment = `% Requires: \\usepackage{${pkgs.join(',')}}\n`;
    return opts.standalone ? wrapStandaloneDocument(body, pkgs, doc?.title) : `${headerComment}${body}`;
  }

  // ==================== 3. CCG PROOF-TREE LATEX ====================

  function toCcgProofLatex(doc, opts = {}) {
    const pkg = opts.proofPackage || 'ebproof'; // 'ebproof' | 'bussproofs' | 'proof'
    const { childrenMap, root } = buildTreeContext(doc);
    const pkgs = ['amsmath', pkg];

    if (!root) {
      const empty = '% Empty CCG derivation.';
      return opts.standalone ? wrapStandaloneDocument(empty, pkgs, doc?.title) : empty;
    }

    const fmtCat = (n) => escTex(n.ccgCat || n.label).replace(/\\textbackslash\{\}/g, '\\backslash ');

    let body = '';
    if (pkg === 'ebproof') {
      const lines = [];
      const emit = (n) => {
        const kids = childrenMap.get(n.id) || [];
        if (!kids.length) {
          lines.push(`  \\hypo{\\textit{${escTex(n.word || n.label)}}}`);
          lines.push(`  \\infer1[\\text{lex}]{${fmtCat(n)}}`);
          return;
        }
        kids.forEach((k) => emit(k.node));
        const arity = Math.min(4, kids.length);
        lines.push(`  \\infer${arity}[${escTex(n.rule || '>')}]{${fmtCat(n)}}`);
      };
      emit(root);
      body = `\\begin{prooftree}\n${lines.join('\n')}\n\\end{prooftree}`;
    } else if (pkg === 'bussproofs') {
      const lines = [];
      const emit = (n) => {
        const kids = childrenMap.get(n.id) || [];
        if (!kids.length) {
          lines.push(`  \\AxiomC{\\textit{${escTex(n.word || n.label)}}}`);
          lines.push(`  \\RightLabel{\\scriptsize lex}`);
          lines.push(`  \\UnaryInfC{$${fmtCat(n)}$}`);
          return;
        }
        kids.forEach((k) => emit(k.node));
        const cmd = kids.length === 1 ? '\\UnaryInfC' : kids.length === 2 ? '\\BinaryInfC' : '\\TrinaryInfC';
        lines.push(`  \\RightLabel{\\scriptsize $${escTex(n.rule || '>')}$}`);
        lines.push(`  ${cmd}{$${fmtCat(n)}$}`);
      };
      emit(root);
      body = `\\begin{prooftree}\n${lines.join('\n')}\n\\end{prooftree}`;
    } else {
      const walk = (n) => {
        const kids = childrenMap.get(n.id) || [];
        if (!kids.length) {
          return `\\infer[\\text{lex}]{${fmtCat(n)}}{\\text{\\textit{${escTex(n.word || n.label)}}}}`;
        }
        return `\\infer[${escTex(n.rule || '>')}]{${fmtCat(n)}}{${kids.map((k) => walk(k.node)).join(' & ')}}`;
      };
      body = `\\[\n${walk(root)}\n\\]`;
    }

    const headerComment = `% Requires: \\usepackage{${pkgs.join(',')}}\n`;
    return opts.standalone ? wrapStandaloneDocument(body, pkgs, doc?.title) : `${headerComment}${body}`;
  }

  // ==================== 4. PREGROUP GRAMMAR TIKZ LATEX ====================

  function toPregroupLatex(doc, opts = {}) {
    const pkgs = ['tikz', 'amsmath'];
    const nodes = doc?.nodes || [];
    const cups = (doc?.edges || []).filter((e) => e.type === 'pregroup-cup');

    const lines = ['\\begin{tikzpicture}[>=stealth, node distance=0.4cm]'];
    let xCursor = 0;
    const atomNodeIds = new Map();

    nodes.forEach((n) => {
      const atoms = Array.isArray(n.pregroupTypes) && n.pregroupTypes.length
        ? n.pregroupTypes
        : [{ base: n.label || 'n', adjoints: [] }];
      const startX = xCursor;

      atoms.forEach((pt, aIdx) => {
        const aId = `${safeNodeId(n.id)}a${aIdx}`;
        atomNodeIds.set(`${n.id}:${aIdx}`, aId);
        const sup = (pt.adjoints || []).join('');
        const mathAtom = `${escMath(pt.base || 'n')}${sup ? `^{${sup}}` : ''}`;
        lines.push(`  \\node (${aId}) at (${xCursor.toFixed(2)}, 0) {$${mathAtom}$};`);
        xCursor += 1.05;
      });

      const midX = (startX + (xCursor - 1.05)) / 2;
      if (n.word) {
        lines.push(`  \\node[above=0.45cm, font=\\itshape] at (${midX.toFixed(2)}, 0) {${escTex(n.word)}};`);
      }
      xCursor += 0.55;
    });

    cups.forEach((c, idx) => {
      const leftId = atomNodeIds.get(`${c.from}:${c.fromAtomIdx ?? 0}`);
      const rightId = atomNodeIds.get(`${c.to}:${c.toAtomIdx ?? 0}`);
      if (!leftId || !rightId) return;
      const depth = (0.55 + (idx % 4) * 0.35).toFixed(2);
      const lbl = c.label ? ` node[midway, below, font=\\scriptsize] {$${escMath(c.label)}$}` : '';
      lines.push(
        `  \\draw[thick, blue!75!black] (${leftId}.south) -- ++(0, -${depth}) -| (${rightId}.south)${lbl};`
      );
    });

    lines.push('\\end{tikzpicture}');
    const body = lines.join('\n');
    const headerComment = `% Requires: \\usepackage{${pkgs.join(',')}}\n`;
    return opts.standalone ? wrapStandaloneDocument(body, pkgs, doc?.title) : `${headerComment}${body}`;
  }

  // ==================== 5. MONTAGUE GRAMMAR (<e,t> & LAMBDA) LATEX ====================

  function toMontagueLatex(doc, opts = {}) {
    const format = opts.montagueFormat || 'ebproof'; // 'ebproof' | 'forest'
    if (format === 'forest') {
      return toForestLatex(doc, { ...opts, showAvms: false });
    }

    const { childrenMap, root } = buildTreeContext(doc);
    const pkgs = ['ebproof', 'amsmath', 'amssymb', 'stmaryrd'];
    if (!root) {
      const empty = '% Empty Montague derivation.';
      return opts.standalone ? wrapStandaloneDocument(empty, pkgs, doc?.title) : empty;
    }

    const lines = [];
    const fmtMontagueNode = (n) => {
      const typeStr = n.montagueSpec?.semType ? ` : ${escMath(n.montagueSpec.semType)}` : '';
      const lamStr = n.montagueSpec?.lambdaExpr ? ` \\;\\leadsto\\; ${escMath(n.montagueSpec.lambdaExpr)}` : '';
      const base = n.word ? `\\llbracket \\text{\\textit{${escTex(n.word)}}} \\rrbracket` : `\\text{${escTex(n.label)}}`;
      return `${base}${typeStr}${lamStr}`;
    };

    const emit = (n) => {
      const kids = childrenMap.get(n.id) || [];
      if (!kids.length) {
        lines.push(`  \\hypo{${fmtMontagueNode(n)}}`);
        return;
      }
      kids.forEach((k) => emit(k.node));
      const arity = Math.min(4, kids.length);
      const rule = escTex(n.montagueSpec?.compRule || n.rule || 'FA');
      lines.push(`  \\infer${arity}[\\text{${rule}}]{${fmtMontagueNode(n)}}`);
    };
    emit(root);

    const body = `\\begin{prooftree}\n${lines.join('\n')}\n\\end{prooftree}`;
    const headerComment = `% Requires: \\usepackage{${pkgs.join(',')}}\n`;
    return opts.standalone ? wrapStandaloneDocument(body, pkgs, doc?.title) : `${headerComment}${body}`;
  }

  // ==================== 6. CONSTRUCTION GRAMMAR (CxG) BOX LATEX ====================

  function toCxgBoxLatex(doc, opts = {}) {
    const pkgs = ['tcolorbox', 'tikz', 'amsmath'];
    const { childrenMap, root } = buildTreeContext(doc);
    if (!root) {
      const empty = '% Empty Construction Grammar diagram.';
      return opts.standalone ? wrapStandaloneDocument(empty, pkgs, doc?.title) : empty;
    }

    const renderBox = (n, depth = 0) => {
      const pad = '  '.repeat(depth);
      const form = escTex(n.cxgSpec?.formPole || n.label);
      const mean = escTex(n.cxgSpec?.meaningPole || '');
      const prag = escTex(n.cxgSpec?.pragmaticsPole || '');
      const inh = n.cxgSpec?.inheritanceParent ? ` \\hfill {\\scriptsize $\\sqsubseteq$ ${escTex(n.cxgSpec.inheritanceParent)}}` : '';
      const title = `${escTex(n.label)}${n.cxgSpec?.coIndex ? ` $_{${escTex(n.cxgSpec.coIndex)}}$` : ''}${inh}`;
      const kids = childrenMap.get(n.id) || [];

      const innerLines = [
        `${pad}  \\textbf{FORM:} \\texttt{${form}}`,
        mean ? `${pad}  \\\\ $\\leftrightarrow$ \\textbf{MEANING:} ${mean}` : '',
        prag ? `${pad}  \\\\ \\textbf{PRAGMATICS:} \\textit{${prag}}` : '',
        n.word ? `${pad}  \\\\ \\textbf{INSTANTIATION:} ``\\textit{${escTex(n.word)}}''` : ''
      ].filter(Boolean);

      if (kids.length) {
        innerLines.push(`${pad}  \\tcblower`);
        innerLines.push(kids.map((k) => renderBox(k.node, depth + 1)).join('\n'));
      }

      return `${pad}\\begin{tcolorbox}[title={${title}}, colback=violet!3, colframe=violet!65!black, fonttitle=\\bfseries\\small]\n${innerLines.join('\n')}\n${pad}\\end{tcolorbox}`;
    };

    const body = renderBox(root, 0);
    const headerComment = `% Requires: \\usepackage{${pkgs.join(',')}}\n`;
    return opts.standalone ? wrapStandaloneDocument(body, pkgs, doc?.title) : `${headerComment}${body}`;
  }

  // ==================== 7. FUSIONAL INTERLINEAR GLOSS LATEX (expex / gb4e) ====================

  function toInterlinearLatex(doc, opts = {}) {
    const pkg = opts.glossPackage || 'expex'; // 'expex' | 'gb4e'
    const pkgs = [pkg];

    // Collect terminal nodes with fusional morphology or surface words
    const terminals = (doc?.nodes || []).filter((n) => n.fusionalMorphology?.surface || n.word);
    const surfaces = [];
    const morphemes = [];
    const glosses = [];
    const translations = [];

    for (const n of terminals) {
      const fm = n.fusionalMorphology;
      const surf = fm?.surface || n.word || '';
      if (!surf) continue;
      surfaces.push(escTex(surf));
      morphemes.push(escTex((fm?.morphemes?.length ? fm.morphemes.join('-') : surf)));
      glosses.push(formatFusionalGlossTex(fm?.gloss || fm?.fusionalFeatures?.join('.') || n.label));
      if (fm?.translation) translations.push(fm.translation);
    }

    const freeTrans = escTex(opts.translation || translations.join(' ') || doc?.title || '');
    let body = '';

    if (pkg === 'gb4e') {
      body = [
        '\\begin{exe}',
        '  \\ex',
        `  \\glll ${surfaces.join(' ')} \\\\`,
        `        ${morphemes.join(' ')} \\\\`,
        `        ${glosses.join(' ')} \\\\`,
        `  \\glt \`${freeTrans}\'`,
        '\\end{exe}'
      ].join('\n');
    } else {
      body = [
        '\\ex',
        '\\begingl',
        `\\gla ${surfaces.join(' ')} //`,
        `\\glb ${morphemes.join(' ')} //`,
        `\\glc ${glosses.join(' ')} //`,
        `\\glft \`${freeTrans}\' //`,
        '\\endgl',
        '\\xe'
      ].join('\n');
    }

    const headerComment = `% Requires: \\usepackage{${pkgs.join(',')}}\n`;
    return opts.standalone ? wrapStandaloneDocument(body, pkgs, doc?.title) : `${headerComment}${body}`;
  }

  // ==================== UNIFIED DISPATCHER ====================

  function exportLatex(doc, opts = {}) {
    const fmt = opts.format || window.VisualSyntaxSchema?.FORMALISM_META?.[doc?.formalism]?.defaultLatex || 'forest';
    if (fmt === 'hpsg-avm') return toAvmLatex(doc, opts);
    if (fmt === 'ccg') return toCcgProofLatex(doc, opts);
    if (fmt === 'pregroup') return toPregroupLatex(doc, opts);
    if (fmt === 'montague') return toMontagueLatex(doc, opts);
    if (fmt === 'cxg') return toCxgBoxLatex(doc, opts);
    if (fmt === 'interlinear') return toInterlinearLatex(doc, opts);
    return toForestLatex(doc, opts);
  }

  return {
    escTex,
    escMath,
    wrapStandaloneDocument,
    compileAvmBody,
    toForestLatex,
    toAvmLatex,
    toCcgProofLatex,
    toPregroupLatex,
    toMontagueLatex,
    toCxgBoxLatex,
    toInterlinearLatex,
    exportLatex
  };
})();