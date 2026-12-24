// web/app/visual_math_studio.js
// Visual Math Function, Statistical/Probability/ML Formula Creator, ML Graph Model Builder,
// Mathematical Type Theory Studio, AND Probability Decision Tree & Fuzzy Logic Reasoner
// with Bidirectional Visual <-> LaTeX <-> Python/R Sync.
window.VisualMathStudio = (() => {
  let katexPromise = null;
  let activeSubMode = 'formula'; // 'formula' | 'mlgraph' | 'typetheory' | 'fuzzytree'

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
      toLatex: (s = {}) => {
        const ctx = String(s.context || 'Γ').trim();
        const term = String(s.term || 't').trim();
        const typ = String(s.typeExpr || 'T').trim();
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
      toPython: (s = {}) => {
        const ctx = String(s.context || 'Gamma').trim();
        const term = String(s.term || 't').trim();
        const typ = String(s.typeExpr || 'T').trim();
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
      }
    };
  }

  function ensureKaTeX() {
    if (window.katex) return Promise.resolve(window.katex);
    if (katexPromise) return katexPromise;
    katexPromise = new Promise((resolve) => {
      if (!document.getElementById('katex-css-cdn')) {
        const link = document.createElement('link');
        link.id = 'katex-css-cdn';
        link.rel = 'stylesheet';
        link.href = 'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css';
        document.head.appendChild(link);
      }
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.js';
      script.onload = () => resolve(window.katex);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
    return katexPromise;
  }

  function createDefaultModel() {
    return {
      templateKey: 'linear_reg',
      fnName: '\\hat{y}',
      fnVar: 'x',
      includeSignature: true,
      colX: 'x',
      colY: 'y',
      colGroup: 'group',
      sheetTitle: 'DataSheet',
      plotMinX: -6,
      plotMaxX: 6,
      plotMinY: -4,
      plotMaxY: 4,
      blocks: [
        { id: 'b1', type: 'raw', value: '\\beta_0 + \\beta_1 x + \\epsilon' }
      ],
      mlGraph: createDefaultMlGraph(),
      fuzzyDecisionTree: window.VisualFuzzyDecisionStudio?.createDefaultTree?.() || null,
      typeTheory: {
        context: 'x : A',
        term: 'lam x => f(x)',
        typeExpr: 'Pi(x : A). B(x)'
      }
    };
  }

  function createDefaultMlGraph() {
    return {
      presetKey: 'pipeline',
      framework: 'python-sklearn',
      nodes: [
        { id: 'n1', label: 'Acoustic / Tabular Input', kind: 'input', params: 'shape=(N, d)' },
        { id: 'n2', label: 'Z-Score / Feature Scaling', kind: 'preprocess', params: 'mean=0, std=1' },
        { id: 'n3', label: 'Linear / Logistic Estimator', kind: 'model', params: 'regularization=L2' },
        { id: 'n4', label: 'Cross-Entropy / MSE Loss', kind: 'loss', params: 'reduction=mean' }
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2', label: 'raw_X' },
        { id: 'e2', from: 'n2', to: 'n3', label: 'scaled_X' },
        { id: 'e3', from: 'n3', to: 'n4', label: 'y_hat' }
      ]
    };
  }

  const ML_GRAPH_PRESETS = {
    pipeline: {
      label: 'Standard ML Feature -> Estimator -> Loss Graph',
      graph: createDefaultMlGraph()
    },
    attention: {
      label: 'Self-Attention / Sequence Encoder Graph',
      graph: {
        presetKey: 'attention',
        framework: 'python-pytorch',
        nodes: [
          { id: 'n1', label: 'Token / Frame Embeddings', kind: 'input', params: 'd_model=256' },
          { id: 'n2', label: 'Q, K, V Projections', kind: 'preprocess', params: 'heads=8' },
          { id: 'n3', label: 'Scaled Dot-Product Attn', kind: 'model', params: 'softmax(QK^T/sqrt(d_k))' },
          { id: 'n4', label: 'Task Head & Loss', kind: 'loss', params: 'NLL / MSE' }
        ],
        edges: [
          { id: 'e1', from: 'n1', to: 'n2', label: 'X' },
          { id: 'e2', from: 'n2', to: 'n3', label: 'Q,K,V' },
          { id: 'e3', from: 'n3', to: 'n4', label: 'context' }
        ]
      }
    },
    hmm_pgm: {
      label: 'Probabilistic Graphical Model (Latent State -> Observation)',
      graph: {
        presetKey: 'hmm_pgm',
        framework: 'r-caret',
        nodes: [
          { id: 'n1', label: 'Prior / Latent State Z_{t-1}', kind: 'input', params: 'P(Z_0)' },
          { id: 'n2', label: 'Transition Kernel Z_t | Z_{t-1}', kind: 'model', params: 'A_{ij}' },
          { id: 'n3', label: 'Emission Likelihood X_t | Z_t', kind: 'model', params: 'B_j(x_t)' },
          { id: 'n4', label: 'Posterior / Marginal LL', kind: 'metric', params: 'log P(X)' }
        ],
        edges: [
          { id: 'e1', from: 'n1', to: 'n2', label: 'transition' },
          { id: 'e2', from: 'n2', to: 'n3', label: 'latent_z' },
          { id: 'e3', from: 'n3', to: 'n4', label: 'likelihood' }
        ]
      }
    },
    autoencoder: {
      label: 'Encoder -> Bottleneck -> Decoder Graph',
      graph: {
        presetKey: 'autoencoder',
        framework: 'python-pytorch',
        nodes: [
          { id: 'n1', label: 'Input Feature Vector x', kind: 'input', params: 'dim=D' },
          { id: 'n2', label: 'Encoder z = f_enc(x)', kind: 'preprocess', params: 'dim=K' },
          { id: 'n3', label: 'Decoder x_hat = g_dec(z)', kind: 'model', params: 'dim=D' },
          { id: 'n4', label: 'Reconstruction Error', kind: 'loss', params: '||x - x_hat||^2' }
        ],
        edges: [
          { id: 'e1', from: 'n1', to: 'n2', label: 'x' },
          { id: 'e2', from: 'n2', to: 'n3', label: 'z' },
          { id: 'e3', from: 'n3', to: 'n4', label: 'x_hat' }
        ]
      }
    }
  };

  const TEMPLATES = {
    zcr: {
      label: 'Zero-Crossing Rate (ZCR — Phonetics)',
      fnName: '\\text{ZCR}',
      fnVar: 'n',
      includeSignature: true,
      blocks: [
        { id: 'z1', type: 'frac', num: '1', den: '2(N - 1)' },
        { id: 'z2', type: 'op', value: '\\cdot' },
        { id: 'z3', type: 'sum', lower: 't=1', upper: 'N-1', body: '\\left| \\operatorname{sgn}(s_t) - \\operatorname{sgn}(s_{t-1}) \\right|' }
      ]
    },
    fourier_phonetics: {
      label: 'Fourier Transform (Phonetic Spectrum / STFT)',
      fnName: 'X',
      fnVar: 'k',
      includeSignature: true,
      blocks: [
        { id: 'f1', type: 'sum', lower: 'n=0', upper: 'N-1', body: 's[n] e^{-j 2\\pi k n / N}' }
      ]
    },
    linear_reg: {
      label: 'Linear Regression Model (OLS)',
      fnName: '\\hat{y}',
      fnVar: 'x',
      includeSignature: true,
      blocks: [
        { id: 'lr1', type: 'raw', value: '\\beta_0 + \\beta_1 x + \\epsilon' }
      ]
    },
    logistic_reg: {
      label: 'Logistic Regression Model (Sigmoid)',
      fnName: 'p',
      fnVar: 'x',
      includeSignature: true,
      blocks: [
        { id: 'lg1', type: 'frac', num: '1', den: '1 + e^{-(\\beta_0 + \\beta_1 x)}' }
      ]
    },
    std_dev: {
      label: 'Sample Standard Deviation (s)',
      fnName: 's',
      fnVar: 'x',
      includeSignature: true,
      blocks: [
        {
          id: 'sd1',
          type: 'sqrt',
          index: '',
          body: '\\frac{1}{N - 1} \\sum_{i=1}^{N} (x_i - \\bar{x})^2'
        }
      ]
    },
    anova: {
      label: 'One-Way ANOVA (F-Statistic)',
      fnName: 'F',
      fnVar: 'k',
      includeSignature: true,
      blocks: [
        {
          id: 'an1',
          type: 'frac',
          num: '\\sum_{j=1}^{k} n_j (\\bar{x}_{\\cdot j} - \\bar{x})^2 / (k - 1)',
          den: '\\sum_{j=1}^{k} \\sum_{i=1}^{n_j} (x_{ij} - \\bar{x}_{\\cdot j})^2 / (N - k)'
        }
      ]
    },
    bayes_rule: {
      label: "Bayes' Theorem (Posterior Probability)",
      fnName: 'P',
      fnVar: 'H \\mid E',
      includeSignature: true,
      blocks: [
        {
          id: 'by1',
          type: 'frac',
          num: 'P(E \\mid H)\\,P(H)',
          den: 'P(E)'
        }
      ]
    },
    poisson_pmf: {
      label: 'Poisson Distribution PMF',
      fnName: 'P',
      fnVar: 'Y = k',
      includeSignature: true,
      blocks: [
        {
          id: 'ps1',
          type: 'frac',
          num: '\\lambda^k e^{-\\lambda}',
          den: 'k!'
        }
      ]
    },
    pearson_r: {
      label: 'Pearson Correlation Coefficient (r)',
      fnName: 'r',
      fnVar: 'x, y',
      includeSignature: true,
      blocks: [
        {
          id: 'pr1',
          type: 'frac',
          num: '\\sum_{i=1}^{n} (x_i - \\bar{x})(y_i - \\bar{y})',
          den: '\\sqrt{\\sum_{i=1}^{n} (x_i - \\bar{x})^2}\\,\\sqrt{\\sum_{i=1}^{n} (y_i - \\bar{y})^2}'
        }
      ]
    },
    cohens_d: {
      label: "Cohen's d Effect Size",
      fnName: 'd',
      fnVar: '1, 2',
      includeSignature: true,
      blocks: [
        {
          id: 'cd1',
          type: 'frac',
          num: '\\bar{x}_1 - \\bar{x}_2',
          den: 's_{\\text{pooled}}'
        }
      ]
    },
    ridge_loss: {
      label: 'Ridge (L2) Regularized Objective',
      fnName: 'J_{\\text{Ridge}}',
      fnVar: '\\beta',
      includeSignature: true,
      blocks: [
        {
          id: 'rd1',
          type: 'raw',
          value: '\\frac{1}{N} \\sum_{i=1}^{N} (y_i - X_i\\beta)^2 + \\lambda \\|\\beta\\|_2^2'
        }
      ]
    },
    lasso_loss: {
      label: 'LASSO (L1) Regularized Objective',
      fnName: 'J_{\\text{LASSO}}',
      fnVar: '\\beta',
      includeSignature: true,
      blocks: [
        {
          id: 'ls1',
          type: 'raw',
          value: '\\frac{1}{2N} \\sum_{i=1}^{N} (y_i - X_i\\beta)^2 + \\alpha \\|\\beta\\|_1'
        }
      ]
    },
    kl_divergence: {
      label: 'KL Divergence (D_KL(P || Q))',
      fnName: 'D_{\\text{KL}}',
      fnVar: 'P \\parallel Q',
      includeSignature: true,
      blocks: [
        {
          id: 'kl1',
          type: 'sum',
          lower: 'i',
          upper: '',
          body: 'P(i) \\ln \\frac{P(i)}{Q(i)}'
        }
      ]
    },
    softmax_fn: {
      label: 'Softmax Activation Function',
      fnName: '\\operatorname{softmax}',
      fnVar: 'z_i',
      includeSignature: true,
      blocks: [
        {
          id: 'sm1',
          type: 'frac',
          num: 'e^{z_i}',
          den: '\\sum_{j=1}^{K} e^{z_j}'
        }
      ]
    },
    cosine_sim: {
      label: 'Cosine Similarity (Embeddings / Vectors)',
      fnName: '\\cos',
      fnVar: '\\theta',
      includeSignature: true,
      blocks: [
        {
          id: 'cs1',
          type: 'frac',
          num: '\\sum_{i=1}^{d} u_i v_i',
          den: '\\sqrt{\\sum_{i=1}^{d} u_i^2}\\,\\sqrt{\\sum_{i=1}^{d} v_i^2}'
        }
      ]
    },
    cross_entropy: {
      label: 'Binary Cross-Entropy Loss',
      fnName: '\\mathcal{L}_{\\text{BCE}}',
      fnVar: 'y, \\hat{y}',
      includeSignature: true,
      blocks: [
        {
          id: 'ce1',
          type: 'raw',
          value: '-\\frac{1}{N} \\sum_{i=1}^{N} \\left[ y_i \\ln(\\hat{y}_i) + (1 - y_i) \\ln(1 - \\hat{y}_i) \\right]'
        }
      ]
    },
    gaussian: {
      label: 'Gaussian Distribution PDF',
      fnName: 'f',
      fnVar: 'x',
      includeSignature: true,
      blocks: [
        { id: 'g1', type: 'frac', num: '1', den: '\\sqrt{2\\pi\\sigma^2}' },
        { id: 'g2', type: 'power', base: 'e', exp: '-\\frac{(x-\\mu)^2}{2\\sigma^2}' }
      ]
    },
    wave: {
      label: 'Damped Sine Wave (2D Plottable)',
      fnName: 'f',
      fnVar: 'x',
      includeSignature: true,
      blocks: [
        { id: 'w1', type: 'power', base: 'e', exp: '-0.2x^2' },
        { id: 'w2', type: 'op', value: '\\cdot' },
        { id: 'w3', type: 'raw', value: '\\sin(2x)' }
      ]
    }
  };

  function blockToLatex(b) {
    switch (b.type) {
      case 'frac': return `\\frac{${b.num || 'a'}}{${b.den || 'b'}}`;
      case 'power': return `{${b.base || 'x'}}^{${b.exp || '2'}}`;
      case 'sub': return `{${b.base || 'x'}}_{${b.sub || 'i'}}`;
      case 'sqrt': return b.index ? `\\sqrt[${b.index}]{${b.body || 'x'}}` : `\\sqrt{${b.body || 'x'}}`;
      case 'integral': return `\\int_{${b.lower || 'a'}}^{${b.upper || 'b'}} ${b.body || 'f(x)'}\\,d${b.diff || 'x'}`;
      case 'sum': return b.upper ? `\\sum_{${b.lower || 'i=1'}}^{${b.upper}} ${b.body || 'a_i'}` : `\\sum_{${b.lower || 'i'}} ${b.body || 'a_i'}`;
      case 'prod': return b.upper ? `\\prod_{${b.lower || 'i=1'}}^{${b.upper}} ${b.body || 'a_i'}` : `\\prod_{${b.lower || 'i'}} ${b.body || 'a_i'}`;
      case 'limit': return `\\lim_{${b.var || 'x'} \\to ${b.to || '\\infty'}} ${b.body || 'f(x)'}`;
      case 'cases': {
        const rows = (b.rows || []).map((r) => `${r.expr || '0'} & \\text{if } ${r.cond || 'x > 0'}`).join(' \\\\ ');
        return `\\begin{cases} ${rows} \\end{cases}`;
      }
      case 'op': return b.value || '+';
      case 'raw':
      default: return b.value || '';
    }
  }

  function modelToLatex(model) {
    const rhs = (model.blocks || []).map(blockToLatex).filter(Boolean).join(' ');
    if (model.includeSignature && model.fnName) {
      return `${model.fnName}(${model.fnVar || 'x'}) = ${rhs}`;
    }
    return rhs;
  }

  function readBalancedGroup(str, startIdx, openCh = '{', closeCh = '}') {
    if (str[startIdx] !== openCh) return null;
    let depth = 0;
    for (let i = startIdx; i < str.length; i++) {
      if (str[i] === openCh && str[i - 1] !== '\\') depth++;
      else if (str[i] === closeCh && str[i - 1] !== '\\') {
        depth--;
        if (depth === 0) return { content: str.slice(startIdx + 1, i), nextIdx: i + 1 };
      }
    }
    return { content: str.slice(startIdx + 1), nextIdx: str.length };
  }

  function parseLatexToModel(latex, currentModel) {
    const out = { ...currentModel, blocks: [] };
    let s = String(latex || '').trim().replace(/^\$\$|\$\$$/g, '').trim();

    const sigMatch = s.match(/^([\\a-zA-Z0-9_{}^]+)\s*\(([^()]+)\)\s*=\s*([\s\S]*)$/);
    if (sigMatch) {
      out.includeSignature = true;
      out.fnName = sigMatch[1].trim();
      out.fnVar = sigMatch[2].trim();
      s = sigMatch[3].trim();
    }

    let i = 0;
    let rawBuf = '';
    const flushRaw = () => {
      const t = rawBuf.trim();
      if (t) out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'raw', value: t });
      rawBuf = '';
    };

    while (i < s.length) {
      if (s.startsWith('\\frac', i)) {
        flushRaw();
        let cur = i + 5;
        while (s[cur] === ' ') cur++;
        const g1 = readBalancedGroup(s, cur);
        if (g1) {
          cur = g1.nextIdx;
          while (s[cur] === ' ') cur++;
          const g2 = readBalancedGroup(s, cur);
          if (g2) {
            out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'frac', num: g1.content.trim(), den: g2.content.trim() });
            i = g2.nextIdx;
            continue;
          }
        }
      }
      if (s.startsWith('\\sqrt', i)) {
        flushRaw();
        let cur = i + 5;
        let index = '';
        if (s[cur] === '[') {
          const gi = readBalancedGroup(s, cur, '[', ']');
          if (gi) { index = gi.content.trim(); cur = gi.nextIdx; }
        }
        while (s[cur] === ' ') cur++;
        const gb = readBalancedGroup(s, cur);
        if (gb) {
          out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: 'sqrt', index, body: gb.content.trim() });
          i = gb.nextIdx;
          continue;
        }
      }
      if (s.startsWith('\\sum', i) || s.startsWith('\\prod', i) || s.startsWith('\\int', i)) {
        flushRaw();
        const kind = s.startsWith('\\int', i) ? 'integral' : s.startsWith('\\sum', i) ? 'sum' : 'prod';
        let cur = i + (kind === 'prod' ? 5 : 4);
        let lower = '', upper = '';
        for (let k = 0; k < 2; k++) {
          while (s[cur] === ' ') cur++;
          if (s[cur] === '_') {
            cur++;
            const g = readBalancedGroup(s, cur);
            if (g) { lower = g.content.trim(); cur = g.nextIdx; }
          } else if (s[cur] === '^') {
            cur++;
            const g = readBalancedGroup(s, cur);
            if (g) { upper = g.content.trim(); cur = g.nextIdx; }
          }
        }
        out.blocks.push({ id: `b-${Date.now()}-${out.blocks.length}`, type: kind, lower, upper, body: s.slice(cur).trim() });
        i = s.length;
        continue;
      }
      rawBuf += s[i];
      i++;
    }
    flushRaw();
    return out;
  }

  function generatePythonCode(model, latexStr) {
    const xCol = model.colX || 'x';
    const yCol = model.colY || 'y';
    const grpCol = model.colGroup || 'group';
    const key = model.templateKey || 'linear_reg';

    const header = `# Generated from Visual Formula Creator & Spreadsheet "${model.sheetTitle || 'DataSheet'}"\n# Formula: ${latexStr}\nimport numpy as np\nimport pandas as pd\n\ndf = pd.DataFrame({"${xCol}": np.linspace(0, 10, 100), "${yCol}": np.sin(np.linspace(0, 10, 100))})\n`;

    if (key === 'zcr') {
      return `${header}\ndef zero_crossing_rate(signal):\n    s = np.asarray(signal, dtype=float)\n    signs = np.sign(s)\n    return float(np.sum(np.abs(np.diff(signs))) / (2.0 * max(1, len(s) - 1)))\n\nprint("ZCR:", zero_crossing_rate(df["${xCol}"]))\n`;
    }
    if (key === 'fourier_phonetics') {
      return `${header}\nsignal = df["${xCol}"].to_numpy(dtype=float)\nfft_mag = np.abs(np.fft.rfft(signal))\nfreqs = np.fft.rfftfreq(len(signal), d=1.0 / 16000.0)\nprint("Peak frequency (Hz):", freqs[int(np.argmax(fft_mag))])\n`;
    }
    if (key === 'linear_reg') {
      return `${header}\nfrom sklearn.linear_model import LinearRegression\n\nreg = LinearRegression().fit(df[["${xCol}"]], df["${yCol}"])\nprint("Intercept:", reg.intercept_, "Slope:", reg.coef_[0], "R2:", reg.score(df[["${xCol}"]], df["${yCol}"]))\n`;
    }
    if (key === 'logistic_reg') {
      return `${header}\nfrom sklearn.linear_model import LogisticRegression\n\ny_bin = (df["${yCol}"] >= df["${yCol}"].median()).astype(int)\nclf = LogisticRegression().fit(df[["${xCol}"]], y_bin)\nprint("Accuracy:", clf.score(df[["${xCol}"]], y_bin))\n`;
    }
    if (key === 'std_dev') {
      return `${header}\nprint("Sample SD:", float(np.std(df["${xCol}"], ddof=1)))\n`;
    }
    if (key === 'anova') {
      return `${header}\nfrom scipy import stats\n\ndf["${grpCol}"] = np.where(df["${xCol}"] >= df["${xCol}"].median(), "A", "B")\ngroups = [g["${yCol}"].to_numpy() for _, g in df.groupby("${grpCol}")]\nf_stat, p_val = stats.f_oneway(*groups)\nprint("ANOVA F:", f_stat, "p:", p_val)\n`;
    }
    if (key === 'bayes_rule') {
      return `${header}\np_h = 0.2\np_e_given_h = 0.85\np_e_given_not_h = 0.10\np_e = p_e_given_h * p_h + p_e_given_not_h * (1.0 - p_h)\nposterior = (p_e_given_h * p_h) / p_e\nprint("Posterior P(H|E):", posterior)\n`;
    }
    if (key === 'poisson_pmf') {
      return `${header}\nfrom scipy import stats\n\nlam = float(np.clip(np.mean(np.abs(df["${xCol}"])), 0.1, 20.0))\npmf_vals = stats.poisson.pmf(np.arange(0, 10), mu=lam)\nprint("Poisson lambda:", lam, "PMF[:5]:", pmf_vals[:5])\n`;
    }
    if (key === 'pearson_r') {
      return `${header}\nr_val = float(np.corrcoef(df["${xCol}"], df["${yCol}"])[0, 1])\nprint("Pearson r:", r_val)\n`;
    }
    if (key === 'cohens_d') {
      return `${header}\ng1 = df["${xCol}"].to_numpy(dtype=float)\ng2 = df["${yCol}"].to_numpy(dtype=float)\npooled_sd = np.sqrt(((len(g1) - 1) * np.var(g1, ddof=1) + (len(g2) - 1) * np.var(g2, ddof=1)) / max(1, len(g1) + len(g2) - 2))\nd_val = float((np.mean(g1) - np.mean(g2)) / (pooled_sd + 1e-12))\nprint("Cohen d:", d_val)\n`;
    }
    if (key === 'ridge_loss') {
      return `${header}\nfrom sklearn.linear_model import Ridge\n\nridge = Ridge(alpha=1.0).fit(df[["${xCol}"]], df["${yCol}"])\nprint("Ridge coef:", ridge.coef_, "intercept:", ridge.intercept_)\n`;
    }
    if (key === 'lasso_loss') {
      return `${header}\nfrom sklearn.linear_model import Lasso\n\nlasso = Lasso(alpha=0.1).fit(df[["${xCol}"]], df["${yCol}"])\nprint("LASSO coef:", lasso.coef_, "intercept:", lasso.intercept_)\n`;
    }
    if (key === 'kl_divergence') {
      return `${header}\nfrom scipy import stats\n\np = np.abs(df["${xCol}"].to_numpy(dtype=float)) + 1e-9\nq = np.abs(df["${yCol}"].to_numpy(dtype=float)) + 1e-9\np /= p.sum(); q /= q.sum()\nprint("KL Divergence:", float(stats.entropy(p, q)))\n`;
    }
    if (key === 'softmax_fn') {
      return `${header}\nz = df["${xCol}"].to_numpy(dtype=float)\ne_z = np.exp(z - np.max(z))\nprobs = e_z / np.sum(e_z)\nprint("Softmax probs[:5]:", probs[:5])\n`;
    }
    if (key === 'cosine_sim') {
      return `${header}\nu = df["${xCol}"].to_numpy(dtype=float)\nv = df["${yCol}"].to_numpy(dtype=float)\ncos_sim = float(np.dot(u, v) / (np.linalg.norm(u) * np.linalg.norm(v) + 1e-12))\nprint("Cosine Similarity:", cos_sim)\n`;
    }
    if (key === 'cross_entropy') {
      return `${header}\ny_true = (df["${yCol}"] >= df["${yCol}"].median()).astype(float).to_numpy()\nz = df["${xCol}"].to_numpy(dtype=float)\ny_hat = np.clip(1.0 / (1.0 + np.exp(-z)), 1e-7, 1.0 - 1e-7)\nbce = float(-np.mean(y_true * np.log(y_hat) + (1.0 - y_true) * np.log(1.0 - y_hat)))\nprint("BCE Loss:", bce)\n`;
    }

    return `${header}\nx = df["${xCol}"].to_numpy(dtype=float)\nmu, sigma = np.mean(x), np.std(x, ddof=1) or 1.0\npdf_vals = (1.0 / (np.sqrt(2 * np.pi) * sigma)) * np.exp(-0.5 * ((x - mu) / sigma) ** 2)\nprint("Gaussian PDF[:5]:", pdf_vals[:5])\n`;
  }

  function generateRCode(model, latexStr) {
    const xCol = model.colX || 'x';
    const yCol = model.colY || 'y';
    const grpCol = model.colGroup || 'group';
    const key = model.templateKey || 'linear_reg';

    const header = `# Generated from Visual Formula Creator & Spreadsheet "${model.sheetTitle || 'DataSheet'}"\n# Formula: ${latexStr}\n\ndf <- data.frame(\n  ${xCol} = seq(-6, 6, length.out = 200),\n  ${yCol} = sin(seq(-6, 6, length.out = 200))\n)\n`;

    if (key === 'zcr') return `${header}\nzcr <- function(s) sum(abs(diff(sign(s)))) / (2 * max(1, length(s) - 1))\ncat("ZCR:", zcr(df$${xCol}), "\\n")\n`;
    if (key === 'fourier_phonetics') return `${header}\nspec <- Mod(fft(df$${xCol}))\nprint(head(spec, 10))\n`;
    if (key === 'linear_reg') return `${header}\nfit <- lm(${yCol} ~ ${xCol}, data = df)\nsummary(fit)\n`;
    if (key === 'logistic_reg') return `${header}\ndf$y_bin <- as.integer(df$${yCol} >= median(df$${yCol}))\nglm_fit <- glm(y_bin ~ ${xCol}, data = df, family = binomial())\nsummary(glm_fit)\n`;
    if (key === 'std_dev') return `${header}\ncat("Sample SD:", sd(df$${xCol}, na.rm = TRUE), "\\n")\n`;
    if (key === 'anova') return `${header}\ndf$${grpCol} <- factor(ifelse(df$${xCol} >= median(df$${xCol}), "A", "B"))\nsummary(aov(${yCol} ~ ${grpCol}, data = df))\n`;
    if (key === 'bayes_rule') return `${header}\nposterior <- (0.85 * 0.20) / (0.85 * 0.20 + 0.10 * 0.80)\ncat("Posterior P(H|E):", posterior, "\\n")\n`;
    if (key === 'poisson_pmf') return `${header}\nlam <- max(0.1, mean(abs(df$${xCol})))\nprint(dpois(0:9, lambda = lam))\n`;
    if (key === 'pearson_r') return `${header}\ncat("Pearson r:", cor(df$${xCol}, df$${yCol}, method = "pearson"), "\\n")\n`;
    if (key === 'cohens_d') return `${header}\npooled_sd <- sqrt(((length(df$${xCol}) - 1)*var(df$${xCol}) + (length(df$${yCol}) - 1)*var(df$${yCol})) / (length(df$${xCol}) + length(df$${yCol}) - 2))\nd_val <- (mean(df$${xCol}) - mean(df$${yCol})) / pooled_sd\ncat("Cohen d:", d_val, "\\n")\n`;
    if (key === 'ridge_loss') return `${header}\nlibrary(MASS)\nprint(lm.ridge(${yCol} ~ ${xCol}, data = df, lambda = 1.0))\n`;
    if (key === 'kl_divergence') return `${header}\np <- abs(df$${xCol}) + 1e-9; q <- abs(df$${yCol}) + 1e-9\np <- p / sum(p); q <- q / sum(q)\ncat("KL Divergence:", sum(p * log(p / q)), "\\n")\n`;
    if (key === 'softmax_fn') return `${header}\nez <- exp(df$${xCol} - max(df$${xCol}))\nprint(head(ez / sum(ez), 5))\n`;
    if (key === 'cosine_sim') return `${header}\ncos_sim <- sum(df$${xCol} * df$${yCol}) / (sqrt(sum(df$${xCol}^2)) * sqrt(sum(df$${yCol}^2)) + 1e-12)\ncat("Cosine Similarity:", cos_sim, "\\n")\n`;

    return `${header}\nprint(summary(dnorm(df$${xCol}, mean = mean(df$${xCol}), sd = sd(df$${xCol}))))\n`;
  }

  function generateMlGraphCode(graph) {
    const nodes = graph.nodes || [];
    const edges = graph.edges || [];
    if (graph.framework === 'r-caret') {
      return `# Machine Learning Graph Pipeline (R caret)\n# Nodes: ${nodes.map((n) => n.label).join(' -> ')}\n# Edges: ${edges.map((e) => `${e.from}->${e.to}(${e.label || ''})`).join(', ')}\n\nlibrary(caret)\nset.seed(42)\nctrl <- trainControl(method = "cv", number = 5, preProc = c("center", "scale"))\nprint("ML Graph Pipeline ready (${nodes.length} nodes, ${edges.length} edges)")\n`;
    }
    if (graph.framework === 'python-pytorch') {
      return `# Machine Learning Computation Graph (PyTorch nn.Module)\n# Stages: ${nodes.map((n) => n.label).join(' -> ')}\nimport torch\nimport torch.nn as nn\n\nclass MLGraphModel(nn.Module):\n    def __init__(self, in_features=16, num_classes=2):\n        super().__init__()\n        self.norm = nn.LayerNorm(in_features)\n        self.head = nn.Linear(in_features, num_classes)\n\n    def forward(self, x):\n        return self.head(self.norm(x))\n\nmodel = MLGraphModel()\ncriterion = nn.CrossEntropyLoss()\nprint("PyTorch ML graph initialized (${nodes.length} nodes, ${edges.length} edges)")\n`;
    }
    return `# Machine Learning Graph Pipeline (Python scikit-learn)\n# Stages: ${nodes.map((n) => n.label).join(' -> ')}\n# Edges: ${edges.map((e) => `${e.from}->${e.to}(${e.label || ''})`).join(', ')}\n\nfrom sklearn.pipeline import Pipeline\nfrom sklearn.preprocessing import StandardScaler\nfrom sklearn.linear_model import LogisticRegression\n\nml_graph_pipeline = Pipeline([\n    ("scaler", StandardScaler()),\n    ("estimator", LogisticRegression(max_iter=1000))\n])\nprint("scikit-learn ML graph ready (${nodes.length} nodes, ${edges.length} edges)")\n`;
  }

  function latexToJsExpr(latex) {
    let s = String(latex || '').trim();
    const eqIdx = s.indexOf('=');
    if (eqIdx >= 0) s = s.slice(eqIdx + 1).trim();

    for (let pass = 0; pass < 6; pass++) {
      const idx = s.indexOf('\\frac');
      if (idx < 0) break;
      let cur = idx + 5;
      while (s[cur] === ' ') cur++;
      const g1 = readBalancedGroup(s, cur);
      if (!g1) break;
      cur = g1.nextIdx;
      while (s[cur] === ' ') cur++;
      const g2 = readBalancedGroup(s, cur);
      if (!g2) break;
      s = s.slice(0, idx) + `((${g1.content})/(${g2.content}))` + s.slice(g2.nextIdx);
    }

    return s
      .replace(/\\sqrt\{([^}]+)\}/g, 'Math.sqrt($1)')
      .replace(/\\sin/g, 'Math.sin')
      .replace(/\\cos/g, 'Math.cos')
      .replace(/\\tan/g, 'Math.tan')
      .replace(/\\ln/g, 'Math.log')
      .replace(/\\exp/g, 'Math.exp')
      .replace(/\\pi/g, 'Math.PI')
      .replace(/\\cdot/g, '*')
      .replace(/\\times/g, '*')
      .replace(/\\sigma/g, '1')
      .replace(/\\mu/g, '0')
      .replace(/\\beta_0/g, '0.5')
      .replace(/\\beta_1/g, '1.2')
      .replace(/\be\^\{([^}]+)\}/g, 'Math.exp($1)')
      .replace(/\be\^([a-zA-Z0-9_-]+)/g, 'Math.exp($1)')
      .replace(/\^\{([^}]+)\}/g, '**($1)')
      .replace(/\^([0-9.]+)/g, '**$1')
      .replace(/[{}]/g, '')
      .replace(/(\d)([a-zA-Z(])/g, '$1*$2')
      .replace(/(\))([a-zA-Z0-9(])/g, '$1*$2');
  }

  function drawPlot(canvas, model, latexStr) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const xMin = Number(model.plotMinX ?? -6);
    const xMax = Number(model.plotMaxX ?? 6);
    const yMin = Number(model.plotMinY ?? -4);
    const yMax = Number(model.plotMaxY ?? 4);
    const toPx = (x) => ((x - xMin) / (xMax - xMin)) * W;
    const toPy = (y) => H - ((y - yMin) / (yMax - yMin)) * H;

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x++) {
      ctx.beginPath(); ctx.moveTo(toPx(x), 0); ctx.lineTo(toPx(x), H); ctx.stroke();
    }
    for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y++) {
      ctx.beginPath(); ctx.moveTo(0, toPy(y)); ctx.lineTo(W, toPy(y)); ctx.stroke();
    }

    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.5;
    if (yMin <= 0 && yMax >= 0) {
      ctx.beginPath(); ctx.moveTo(0, toPy(0)); ctx.lineTo(W, toPy(0)); ctx.stroke();
    }
    if (xMin <= 0 && xMax >= 0) {
      ctx.beginPath(); ctx.moveTo(toPx(0), 0); ctx.lineTo(toPx(0), H); ctx.stroke();
    }

    const jsExpr = latexToJsExpr(latexStr);
    let fn = null;
    try {
      fn = new Function('x', `return (${jsExpr});`);
      fn(0);
    } catch {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px Tahoma, sans-serif';
      ctx.fillText('Statistical / multi-variable formula (see generated Python & R code)', 12, 22);
      return;
    }

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let started = false;
    for (let px = 0; px <= W; px++) {
      const x = xMin + (px / W) * (xMax - xMin);
      let y;
      try { y = fn(x); } catch { y = NaN; }
      if (!Number.isFinite(y) || Math.abs(y) > 1e5) { started = false; continue; }
      const py = toPy(y);
      if (!started) { ctx.moveTo(px, py); started = true; }
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  function render(container, initialModel, onChange) {
    let model = initialModel || createDefaultModel();
    if (!model.mlGraph) model.mlGraph = createDefaultMlGraph();
    if (!model.typeTheory) model.typeTheory = { context: 'x : A', term: 'lam x => f(x)', typeExpr: 'Pi(x : A). B(x)' };
    let latexText = modelToLatex(model);
    let codeLang = 'python';

    const notify = () => {
      if (typeof onChange === 'function') onChange(model, latexText);
    };

    function draw() {
      container.innerHTML = `
        <div class="card" style="border-left:4px solid #0284c7;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ${activeSubMode === 'formula' ? '' : 'ghost'}" id="vm-mode-formula">∑ Statistical / ML Formulas & Code</button>
              <button type="button" class="btn ${activeSubMode === 'mlgraph' ? '' : 'ghost'}" id="vm-mode-mlgraph">🕸️ ML Graph Model Creator</button>
              <button type="button" class="btn ${activeSubMode === 'typetheory' ? '' : 'ghost'}" id="vm-mode-tt">📐 Type Theory (Python ↔ LaTeX)</button>
              <button type="button" class="btn ${activeSubMode === 'fuzzytree' ? '' : 'ghost'}" id="vm-mode-fuzzytree">🌳 Fuzzy Decision Tree</button>
            </div>
            <div class="row">
              <select id="vm-tpl">
                <option value="">Statistical / Probability / ML Templates...</option>
                ${Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}" ${model.templateKey === k ? 'selected' : ''}>${t.label}</option>`).join('')}
              </select>
              <button type="button" class="btn secondary" id="vm-copy-tex">Copy LaTeX</button>
              <button type="button" class="btn ghost" id="vm-export-tex">Export .tex</button>
            </div>
          </div>
          <div id="vm-subbody"></div>
        </div>
      `;

      container.querySelector('#vm-mode-formula').onclick = () => { activeSubMode = 'formula'; draw(); };
      container.querySelector('#vm-mode-mlgraph').onclick = () => { activeSubMode = 'mlgraph'; draw(); };
      container.querySelector('#vm-mode-tt').onclick = () => { activeSubMode = 'typetheory'; draw(); };
      container.querySelector('#vm-mode-fuzzytree').onclick = () => { activeSubMode = 'fuzzytree'; draw(); };

      container.querySelector('#vm-tpl').onchange = (e) => {
        const key = e.target.value;
        const tpl = TEMPLATES[key];
        if (!tpl) return;
        model.templateKey = key;
        model.fnName = tpl.fnName;
        model.fnVar = tpl.fnVar;
        model.includeSignature = tpl.includeSignature;
        model.blocks = JSON.parse(JSON.stringify(tpl.blocks));
        latexText = modelToLatex(model);
        activeSubMode = 'formula';
        draw();
        notify();
      };
      container.querySelector('#vm-copy-tex').onclick = () => {
        const tt = getTT();
        const texOut = activeSubMode === 'typetheory' ? tt.toLatex(model.typeTheory) : latexText;
        navigator.clipboard?.writeText(`\\[\n${texOut}\n\\]`);
      };
      container.querySelector('#vm-export-tex').onclick = () => {
        const tt = getTT();
        const texOut = activeSubMode === 'typetheory' ? tt.toLatex(model.typeTheory) : latexText;
        const doc = `\\documentclass{article}\n\\usepackage{amsmath,amssymb}\n\\begin{document}\n\\[\n${texOut}\n\\]\n\\end{document}\n`;
        window.typologyDesktop?.exportFile?.({ defaultName: 'math_type_theory_formula.tex', content: doc, isBase64: false });
      };

      const subbody = container.querySelector('#vm-subbody');
      if (activeSubMode === 'mlgraph') renderMlGraphBuilder(subbody);
      else if (activeSubMode === 'typetheory') renderTypeTheoryBuilder(subbody);
      else if (activeSubMode === 'fuzzytree') renderFuzzyDecisionTreeBuilder(subbody);
      else renderFormulaAndCodeBuilder(subbody);
    }

    function renderFuzzyDecisionTreeBuilder(host) {
      if (!window.VisualFuzzyDecisionStudio?.render) {
        host.innerHTML = `<div class="card"><p style="color:var(--muted);">VisualFuzzyDecisionStudio is not loaded.</p></div>`;
        return;
      }
      if (!model.fuzzyDecisionTree && window.VisualFuzzyDecisionStudio.createDefaultTree) {
        model.fuzzyDecisionTree = window.VisualFuzzyDecisionStudio.createDefaultTree();
      }
      window.VisualFuzzyDecisionStudio.render(host, model.fuzzyDecisionTree, (nextTree) => {
        model.fuzzyDecisionTree = nextTree;
        notify();
      });
    }

    function renderTypeTheoryBuilder(host) {
      const tt = getTT();
      const spec = model.typeTheory;
      const ttLatex = tt.toLatex(spec);
      const ttPy = tt.toPython(spec);

      host.innerHTML = `
        <div class="row" style="margin-bottom:10px;padding:8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:6px;justify-content:space-between;">
          <div class="row" style="gap:6px;">
            <strong style="font-size:12px;">📐 Martin-Löf Dependent Type Theory:</strong>
            <select id="vm-tt-tpl">
              <option value="">Load Type Theory Construct...</option>
              ${Object.entries(tt.TYPE_TEMPLATES || {}).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="row" style="gap:6px;">
            <button type="button" class="btn secondary" id="vm-tt-sync-tex">⇄ Sync LaTeX → Python</button>
            <button type="button" class="btn" id="vm-tt-sync-py">⇄ Sync Python → LaTeX</button>
          </div>
        </div>

        <div class="grid-3" style="gap:8px;margin-bottom:10px;">
          <label style="font-size:12px;">Context (Γ)
            <input id="vm-tt-ctx" class="mono" value="${(spec.context || '').replace(/"/g, '"')}" style="width:100%;" />
          </label>
          <label style="font-size:12px;">Term (t)
            <input id="vm-tt-term" class="mono" value="${(spec.term || '').replace(/"/g, '"')}" style="width:100%;" />
          </label>
          <label style="font-size:12px;">Type (T — Π / Σ / Id / Type_i)
            <input id="vm-tt-type" class="mono" value="${(spec.typeExpr || '').replace(/"/g, '"')}" style="width:100%;" />
          </label>
        </div>

        <div class="grid-2" style="align-items:start;">
          <div>
            <div id="vm-tt-katex" style="min-height:68px;padding:12px;background:#ffffff;color:#0f172a;border:1px solid var(--card-border);border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:17px;margin-bottom:8px;overflow:auto;"></div>
            <strong style="font-size:12px;">Bidirectional LaTeX Judgment</strong>
            <textarea id="vm-tt-tex-box" class="mono" rows="6" style="width:100%;margin-top:4px;">${ttLatex}</textarea>
          </div>

          <div>
            <div class="row" style="justify-content:space-between;margin-bottom:4px;">
              <strong style="font-size:12px;">Bidirectional Python Type Theory Code</strong>
              <button type="button" class="btn ghost" id="vm-tt-save-py" style="padding:3px 8px;font-size:11px;">Save .py</button>
            </div>
            <textarea id="vm-tt-py-box" class="mono" rows="12" style="width:100%;">${ttPy}</textarea>
          </div>
        </div>
      `;

      const refreshPreview = async () => {
        const texBox = host.querySelector('#vm-tt-tex-box');
        const pyBox = host.querySelector('#vm-tt-py-box');
        const kOut = host.querySelector('#vm-tt-katex');
        const nextTex = tt.toLatex(model.typeTheory);
        texBox.value = nextTex;
        pyBox.value = tt.toPython(model.typeTheory);
        const katexLib = await ensureKaTeX();
        if (katexLib && kOut) {
          try { katexLib.render(nextTex, kOut, { displayMode: true, throwOnError: false }); }
          catch { kOut.textContent = nextTex; }
        } else if (kOut) {
          kOut.textContent = nextTex;
        }
      };

      host.querySelector('#vm-tt-tpl').onchange = (e) => {
        const tpl = tt.TYPE_TEMPLATES?.[e.target.value];
        if (!tpl) return;
        model.typeTheory = { context: tpl.context, term: tpl.term, typeExpr: tpl.typeExpr };
        renderTypeTheoryBuilder(host);
        notify();
      };
      host.querySelector('#vm-tt-ctx').oninput = (e) => { model.typeTheory.context = e.target.value; refreshPreview(); notify(); };
      host.querySelector('#vm-tt-term').oninput = (e) => { model.typeTheory.term = e.target.value; refreshPreview(); notify(); };
      host.querySelector('#vm-tt-type').oninput = (e) => { model.typeTheory.typeExpr = e.target.value; refreshPreview(); notify(); };

      host.querySelector('#vm-tt-sync-tex').onclick = () => {
        model.typeTheory = tt.parseFromLatexOrPython(host.querySelector('#vm-tt-tex-box').value, model.typeTheory);
        renderTypeTheoryBuilder(host);
        notify();
      };
      host.querySelector('#vm-tt-sync-py').onclick = () => {
        model.typeTheory = tt.parseFromLatexOrPython(host.querySelector('#vm-tt-py-box').value, model.typeTheory);
        renderTypeTheoryBuilder(host);
        notify();
      };
      host.querySelector('#vm-tt-save-py').onclick = () => {
        window.typologyDesktop?.exportFile?.({
          defaultName: 'type_theory_model.py',
          content: host.querySelector('#vm-tt-py-box').value,
          isBase64: false
        });
      };

      refreshPreview();
    }

    function renderFormulaAndCodeBuilder(host) {
      host.innerHTML = `
        <div class="row" style="margin-bottom:10px;padding:8px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:6px;">
          <strong style="font-size:12px;">📊 Spreadsheet Binding:</strong>
          <label style="font-size:11.5px;">Sheet: <input id="vm-sheet-name" value="${(model.sheetTitle || 'DataSheet').replace(/"/g, '"')}" style="width:110px;" /></label>
          <label style="font-size:11.5px;">X / Signal Col: <input id="vm-col-x" value="${(model.colX || 'x').replace(/"/g, '"')}" style="width:85px;" /></label>
          <label style="font-size:11.5px;">Y / Target Col: <input id="vm-col-y" value="${(model.colY || 'y').replace(/"/g, '"')}" style="width:85px;" /></label>
          <label style="font-size:11.5px;">Group Col: <input id="vm-col-grp" value="${(model.colGroup || 'group').replace(/"/g, '"')}" style="width:85px;" /></label>
          <div class="row" style="margin-left:auto;gap:4px;">
            <button type="button" class="btn ghost vm-add-blk" data-btype="frac" style="padding:3px 7px;font-size:11px;">+ Frac</button>
            <button type="button" class="btn ghost vm-add-blk" data-btype="sum" style="padding:3px 7px;font-size:11px;">+ Sum</button>
            <button type="button" class="btn ghost vm-add-blk" data-btype="sqrt" style="padding:3px 7px;font-size:11px;">+ Root</button>
            <button type="button" class="btn ghost vm-add-blk" data-btype="power" style="padding:3px 7px;font-size:11px;">+ Power</button>
            <button type="button" class="btn ghost vm-add-blk" data-btype="raw" style="padding:3px 7px;font-size:11px;">+ Term</button>
          </div>
        </div>

        <div class="grid-2" style="align-items:start;">
          <div>
            <div id="vm-katex-out" style="min-height:64px;padding:12px;background:#ffffff;color:#0f172a;border:1px solid var(--card-border);border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:17px;margin-bottom:8px;overflow:auto;"></div>

            <div class="row" style="justify-content:space-between;margin-bottom:4px;">
              <strong style="font-size:12px;">Bidirectional LaTeX</strong>
              <button type="button" class="btn" id="vm-parse-latex" style="padding:2px 8px;font-size:11px;">⇄ Sync LaTeX → Blocks</button>
            </div>
            <textarea id="vm-latex-in" class="mono" rows="3" style="width:100%;margin-bottom:8px;">${latexText}</textarea>

            <div id="vm-blocks-host" style="max-height:220px;overflow:auto;margin-bottom:8px;"></div>

            <canvas id="vm-plot-canvas" width="440" height="150" style="width:100%;border:1px solid var(--card-border);border-radius:6px;background:#ffffff;"></canvas>
          </div>

          <div>
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <div class="row" style="gap:6px;">
                <button type="button" class="btn ${codeLang === 'python' ? '' : 'ghost'}" id="vm-code-py" style="padding:4px 10px;font-size:11.5px;">🐍 Python Code</button>
                <button type="button" class="btn ${codeLang === 'r' ? '' : 'ghost'}" id="vm-code-r" style="padding:4px 10px;font-size:11.5px;">📊 R Code</button>
              </div>
              <div class="row" style="gap:6px;">
                <button type="button" class="btn secondary" id="vm-copy-code" style="padding:4px 9px;font-size:11.5px;">Copy Code</button>
                <button type="button" class="btn ghost" id="vm-save-code" style="padding:4px 9px;font-size:11.5px;">Save ${codeLang === 'python' ? '.py' : '.R'}</button>
              </div>
            </div>
            <textarea id="vm-code-out" class="mono" rows="21" style="width:100%;">${
              codeLang === 'python' ? generatePythonCode(model, latexText) : generateRCode(model, latexText)
            }</textarea>
          </div>
        </div>
      `;

      const refreshCodeAndPreview = async () => {
        latexText = host.querySelector('#vm-latex-in').value;
        const kOut = host.querySelector('#vm-katex-out');
        const katexLib = await ensureKaTeX();
        if (katexLib && kOut) {
          try { katexLib.render(latexText || 'f(x)', kOut, { displayMode: true, throwOnError: false }); }
          catch { kOut.textContent = latexText; }
        } else if (kOut) {
          kOut.textContent = latexText;
        }
        const plotCanvas = host.querySelector('#vm-plot-canvas');
        if (plotCanvas) drawPlot(plotCanvas, model, latexText);
        const codeArea = host.querySelector('#vm-code-out');
        if (codeArea) {
          codeArea.value = codeLang === 'python' ? generatePythonCode(model, latexText) : generateRCode(model, latexText);
        }
      };

      const blocksHost = host.querySelector('#vm-blocks-host');
      blocksHost.innerHTML = model.blocks
        .map((b, idx) => {
          const inner = b.type === 'frac'
            ? `<div class="grid-2"><input class="vm-f" data-i="${idx}" data-k="num" value="${(b.num || '').replace(/"/g, '"')}" placeholder="Numerator" /><input class="vm-f" data-i="${idx}" data-k="den" value="${(b.den || '').replace(/"/g, '"')}" placeholder="Denominator" /></div>`
            : b.type === 'sum'
            ? `<div class="grid-3"><input class="vm-f" data-i="${idx}" data-k="lower" value="${(b.lower || '').replace(/"/g, '"')}" placeholder="Lower" /><input class="vm-f" data-i="${idx}" data-k="upper" value="${(b.upper || '').replace(/"/g, '"')}" placeholder="Upper" /><input class="vm-f" data-i="${idx}" data-k="body" value="${(b.body || '').replace(/"/g, '"')}" placeholder="Summand" /></div>`
            : b.type === 'sqrt'
            ? `<div class="grid-2"><input class="vm-f" data-i="${idx}" data-k="index" value="${(b.index || '').replace(/"/g, '"')}" placeholder="Root index (blank=2)" /><input class="vm-f" data-i="${idx}" data-k="body" value="${(b.body || '').replace(/"/g, '"')}" placeholder="Expression" /></div>`
            : b.type === 'power'
            ? `<div class="grid-2"><input class="vm-f" data-i="${idx}" data-k="base" value="${(b.base || '').replace(/"/g, '"')}" placeholder="Base" /><input class="vm-f" data-i="${idx}" data-k="exp" value="${(b.exp || '').replace(/"/g, '"')}" placeholder="Exponent" /></div>`
            : `<input class="vm-f mono" data-i="${idx}" data-k="value" value="${(b.value || '').replace(/"/g, '"')}" style="width:100%;" />`;

          return `
            <div class="card" style="padding:7px 9px;margin-bottom:6px;border-left:3px solid #38bdf8;">
              <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                <span class="pill" style="font-size:10px;">${b.type.toUpperCase()}</span>
                <button type="button" class="btn danger vm-del" data-i="${idx}" style="padding:1px 6px;font-size:10px;">×</button>
              </div>
              ${inner}
            </div>`;
        })
        .join('');

      blocksHost.querySelectorAll('.vm-f').forEach((inp) => {
        inp.oninput = () => {
          model.blocks[Number(inp.dataset.i)][inp.dataset.k] = inp.value;
          latexText = modelToLatex(model);
          host.querySelector('#vm-latex-in').value = latexText;
          refreshCodeAndPreview();
          notify();
        };
      });
      blocksHost.querySelectorAll('.vm-del').forEach((b) => {
        b.onclick = () => {
          model.blocks.splice(Number(b.dataset.i), 1);
          latexText = modelToLatex(model);
          draw();
          notify();
        };
      });

      host.querySelectorAll('.vm-add-blk').forEach((btn) => {
        btn.onclick = () => {
          const t = btn.dataset.btype;
          const id = `b-${Date.now()}`;
          const map = {
            frac: { id, type: 'frac', num: 'a', den: 'b' },
            sum: { id, type: 'sum', lower: 'i=1', upper: 'n', body: 'x_i' },
            sqrt: { id, type: 'sqrt', index: '', body: 'x' },
            power: { id, type: 'power', base: 'x', exp: '2' },
            raw: { id, type: 'raw', value: '+ x' }
          };
          model.blocks.push(map[t]);
          latexText = modelToLatex(model);
          draw();
          notify();
        };
      });

      host.querySelector('#vm-sheet-name').oninput = (e) => { model.sheetTitle = e.target.value; refreshCodeAndPreview(); notify(); };
      host.querySelector('#vm-col-x').oninput = (e) => { model.colX = e.target.value; refreshCodeAndPreview(); notify(); };
      host.querySelector('#vm-col-y').oninput = (e) => { model.colY = e.target.value; refreshCodeAndPreview(); notify(); };
      host.querySelector('#vm-col-grp').oninput = (e) => { model.colGroup = e.target.value; refreshCodeAndPreview(); notify(); };

      host.querySelector('#vm-latex-in').oninput = () => refreshCodeAndPreview();
      host.querySelector('#vm-parse-latex').onclick = () => {
        model = parseLatexToModel(host.querySelector('#vm-latex-in').value, model);
        latexText = modelToLatex(model);
        draw();
        notify();
      };

      host.querySelector('#vm-code-py').onclick = () => { codeLang = 'python'; renderFormulaAndCodeBuilder(host); };
      host.querySelector('#vm-code-r').onclick = () => { codeLang = 'r'; renderFormulaAndCodeBuilder(host); };
      host.querySelector('#vm-copy-code').onclick = () => navigator.clipboard?.writeText(host.querySelector('#vm-code-out').value);
      host.querySelector('#vm-save-code').onclick = () => {
        const ext = codeLang === 'python' ? 'py' : 'R';
        window.typologyDesktop?.exportFile?.({
          defaultName: `${model.templateKey || 'model'}.${ext}`,
          content: host.querySelector('#vm-code-out').value,
          isBase64: false
        });
      };

      refreshCodeAndPreview();
    }

    function renderMlGraphBuilder(host) {
      const g = model.mlGraph;
      const svgW = 540;
      const svgH = 230;
      const nCount = Math.max(1, g.nodes.length);
      const nodePositions = new Map();

      g.nodes.forEach((nd, i) => {
        const x = 80 + ((svgW - 160) / Math.max(1, nCount - 1)) * i;
        const y = i % 2 === 0 ? 82 : 148;
        nodePositions.set(nd.id, { x: nCount === 1 ? svgW / 2 : x, y });
      });

      let svgEdges = '';
      for (const ed of g.edges) {
        const p1 = nodePositions.get(ed.from);
        const p2 = nodePositions.get(ed.to);
        if (!p1 || !p2) continue;
        svgEdges += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#0284c7" stroke-width="2" marker-end="url(#ml-arr)" />`;
        if (ed.label) {
          svgEdges += `<text x="${(p1.x + p2.x) / 2}" y="${(p1.y + p2.y) / 2 - 8}" text-anchor="middle" font-size="11" fill="#1e3a8a">${ed.label}</text>`;
        }
      }

      let svgNodes = '';
      for (const nd of g.nodes) {
        const pos = nodePositions.get(nd.id);
        svgNodes += `
          <g transform="translate(${pos.x}, ${pos.y})">
            <rect x="-62" y="-22" width="124" height="44" rx="7" fill="#ffffff" stroke="#0284c7" stroke-width="2" />
            <text x="0" y="-3" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${nd.label}</text>
            <text x="0" y="12" text-anchor="middle" font-size="9" fill="#475569">[${nd.kind}]</text>
          </g>`;
      }

      host.innerHTML = `
        <div class="row" style="justify-content:space-between;margin-bottom:8px;">
          <div class="row" style="gap:6px;">
            <select id="mlg-preset">
              <option value="">Load ML Graph Preset...</option>
              ${Object.entries(ML_GRAPH_PRESETS).map(([k, p]) => `<option value="${k}" ${g.presetKey === k ? 'selected' : ''}>${p.label}</option>`).join('')}
            </select>
            <input id="mlg-nd-lbl" placeholder="New Node (e.g., Attention Head)" />
            <select id="mlg-nd-kind">
              <option value="input">input</option>
              <option value="preprocess">preprocess</option>
              <option value="model" selected>model</option>
              <option value="loss">loss</option>
              <option value="metric">metric</option>
            </select>
            <button type="button" class="btn" id="mlg-add-nd">+ Add Node</button>
          </div>
          <select id="mlg-fw">
            <option value="python-sklearn" ${g.framework === 'python-sklearn' ? 'selected' : ''}>Python (scikit-learn Pipeline)</option>
            <option value="python-pytorch" ${g.framework === 'python-pytorch' ? 'selected' : ''}>Python (PyTorch nn.Module)</option>
            <option value="r-caret" ${g.framework === 'r-caret' ? 'selected' : ''}>R (caret / glm)</option>
          </select>
        </div>

        <div class="grid-2" style="align-items:start;">
          <div>
            <div style="background:#ffffff;border:1px solid var(--card-border);border-radius:6px;padding:6px;margin-bottom:8px;">
              <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" style="width:100%;height:auto;display:block;">
                <defs>
                  <marker id="ml-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7"/>
                  </marker>
                </defs>
                ${svgEdges}
                ${svgNodes}
              </svg>
            </div>
            <div class="row" style="gap:6px;">
              <select id="mlg-e-from">${g.nodes.map((n) => `<option value="${n.id}">${n.label}</option>`).join('')}</select>
              <span>→</span>
              <select id="mlg-e-to">${g.nodes.map((n) => `<option value="${n.id}">${n.label}</option>`).join('')}</select>
              <input id="mlg-e-lbl" placeholder="Edge / Tensor" style="width:105px;" />
              <button type="button" class="btn secondary" id="mlg-add-edge">+ Connect</button>
            </div>
          </div>

          <div>
            <div class="row" style="justify-content:space-between;margin-bottom:4px;">
              <strong style="font-size:12px;">Generated ML Graph Code</strong>
              <button type="button" class="btn secondary" id="mlg-copy" style="padding:3px 8px;font-size:11px;">Copy Graph Code</button>
            </div>
            <textarea class="mono" rows="14" style="width:100%;">${generateMlGraphCode(g)}</textarea>
          </div>
        </div>
      `;

      host.querySelector('#mlg-preset').onchange = (e) => {
        const p = ML_GRAPH_PRESETS[e.target.value];
        if (!p) return;
        model.mlGraph = JSON.parse(JSON.stringify(p.graph));
        draw();
        notify();
      };
      host.querySelector('#mlg-add-nd').onclick = () => {
        const lbl = host.querySelector('#mlg-nd-lbl').value.trim() || `Stage ${g.nodes.length + 1}`;
        g.nodes.push({ id: `n-${Date.now()}`, label: lbl, kind: host.querySelector('#mlg-nd-kind').value, params: '' });
        draw();
        notify();
      };
      host.querySelector('#mlg-add-edge').onclick = () => {
        const from = host.querySelector('#mlg-e-from').value;
        const to = host.querySelector('#mlg-e-to').value;
        if (!from || !to || from === to) return;
        g.edges.push({ id: `e-${Date.now()}`, from, to, label: host.querySelector('#mlg-e-lbl').value.trim() || 'tensor' });
        draw();
        notify();
      };
      host.querySelector('#mlg-fw').onchange = (e) => { g.framework = e.target.value; draw(); notify(); };
      host.querySelector('#mlg-copy').onclick = () => navigator.clipboard?.writeText(generateMlGraphCode(g));
    }

    draw();
  }

  return { render, createDefaultModel, modelToLatex, parseLatexToModel };
})();