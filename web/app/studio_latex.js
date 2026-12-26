// web/app/studio_latex.js
window.StudioLatex = (() => {
  const LATEX_SNIPPETS = {
    tree: `\\begin{forest}\n[CP\n  [DP [\\textit{Subject}]]\n  [C'\n    [C]\n    [TP [T] [VP [V] [DP [\\textit{Object}]]]]\n  ]\n]\n\\end{forest}`,
    rrg: `% Role and Reference Grammar (RRG) Layered Structure of the Clause\n\\begin{tabular}{l l}\n\\textbf{CLAUSE} & [\\textsubscript{CORE} [\\textsubscript{ARG} NP] [\\textsubscript{NUC} PRED] [\\textsubscript{ARG} NP]] \\\\\n\\textbf{OPERATOR PROJECTION} & $\\langle\\textsubscript{IF} \\text{DEC} \\langle\\textsubscript{TNS} \\text{PST} \\langle\\textsubscript{ASP} \\text{PFV}\\rangle\\rangle\\rangle$\n\\end{tabular}`,
    avm: `% HPSG Attribute-Value Matrix (AVM)\n\\left[\\begin{array}{ll}\n\\textsc{phon} & \\langle \\text{word} \\rangle \\\\\n\\textsc{synsem|loc} & \\left[\\begin{array}{ll}\n  \\textsc{cat|head} & \\textit{verb} \\\\\n  \\textsc{val|subj} & \\langle \\text{NP}[\\textit{nom}] \\rangle \\\\\n  \\textsc{val|comps} & \\langle \\text{NP}[\\textit{acc}] \\rangle\n\\end{array}\\right]\n\\end{array}\\right]`,
    pregroup: `% Pregroup Grammar Contraction Diagram (n^r \\cdot n \\to 1, n^l \\cdot n \\to 1)\n\\begin{tikzpicture}[>=stealth, node distance=0.4cm]\n  \\node (w1a0) at (0.00, 0) {$n$};\n  \\node[above=0.45cm, font=\\itshape] at (0.00, 0) {Dogs};\n  \\node (w2a0) at (1.60, 0) {$n^{r}$};\n  \\node (w2a1) at (2.65, 0) {$s$};\n  \\node (w2a2) at (3.70, 0) {$n^{l}$};\n  \\node[above=0.45cm, font=\\itshape] at (2.65, 0) {chase};\n  \\node (w3a0) at (5.30, 0) {$n$};\n  \\node[above=0.45cm, font=\\itshape] at (5.30, 0) {cats};\n  \\draw[thick, blue!75!black] (w1a0.south) -- ++(0, -0.55) -| (w2a0.south) node[midway, below, font=\\scriptsize] {$n \\cdot n^{r} \\to 1$};\n  \\draw[thick, blue!75!black] (w2a2.south) -- ++(0, -0.55) -| (w3a0.south) node[midway, below, font=\\scriptsize] {$n^{l} \\cdot n \\to 1$};\n\\end{tikzpicture}`,
    montague: `% Montague Grammar (<e,t>) Derivation with FA / PM / PA / QR\n\\begin{prooftree}\n  \\hypo{\\llbracket \\text{\\textit{every student}} \\rrbracket : \\langle\\langle e,t\\rangle,t\\rangle \\leadsto \\lambda P.\\,\\forall x[\\text{student}'(x) \\to P(x)]}\n  \\hypo{\\llbracket \\text{\\textit{Mary}} \\rrbracket : e \\leadsto \\text{mary}}\n  \\hypo{\\llbracket \\text{\\textit{saw}} \\rrbracket : \\langle e,\\langle e,t\\rangle\\rangle \\leadsto \\lambda x.\\lambda y.\\,\\text{saw}'(x)(y)}\n  \\hypo{\\llbracket t_1 \\rrbracket^g : e \\leadsto x_1}\n  \\infer2[\\text{FA}]{\\text{VP} : \\langle e,t\\rangle \\leadsto \\lambda y.\\,\\text{saw}'(x_1)(y)}\n  \\infer2[\\text{FA}]{\\text{TP} : t \\leadsto \\text{saw}'(x_1)(\\text{mary})}\n  \\infer1[\\text{PA}]{\\lambda 1 : \\langle e,t\\rangle \\leadsto \\lambda x_1.\\,\\text{saw}'(x_1)(\\text{mary})}\n  \\infer2[\\text{FA / QR}]{\\text{TP} : t \\leadsto \\forall x[\\text{student}'(x) \\to \\text{saw}'(x)(\\text{mary})]}\n\\end{prooftree}`,
    gloss: `\\ex\n\\begingl\n\\gla Morpheme-1 Morpheme-2 //\n\\glb \\textsc{3sg.erg}-stem \\textsc{obj}-3\\textsc{sg.abs} //\n\\glft \`Free translation.' //\n\\endgl\n\\xe`,
    graph: `\\begin{tikzpicture}[node distance=2.5cm, auto]\n  \\node (A) [draw, rounded corners] {Agent};\n  \\node (P) [draw, rounded corners, right of=A] {Patient};\n  \\draw[->] (A) -- node {\\textsc{caus}} (P);\n\\end{tikzpicture}`,
    bargraph: `\\begin{tikzpicture}\n\\begin{axis}[ybar, symbolic x coords={SOV,SVO,VSO,VOS,OVS,OSV}, xtick=data, ylabel={Languages}]\n  \\addplot coordinates {(SOV,565) (SVO,488) (VSO,95) (VOS,25) (OVS,11) (OSV,4)};\n\\end{axis}\n\\end{tikzpicture}`
  };

  // ==================== EXTENDED KEY: SYMBOLS, TREES & FUNCTIONS ====================
  const EXTENDED_KEY = {
    symbols: [
      { group: 'IPA Consonants', symbol: 'ʃ / ʒ', latex: '\\textipa{S} / \\textipa{Z}', pkg: 'tipa', meaning: 'Voiceless and voiced postalveolar sibilant fricatives (e.g., English "ship" /ʃ/, "measure" /ʒ/).' },
      { group: 'IPA Consonants', symbol: 'ʂ / ʐ', latex: '\\textipa{\\:s} / \\textipa{\\:z}', pkg: 'tipa', meaning: 'Voiceless and voiced retroflex sibilant fricatives articulated with curled/subapical tongue tip.' },
      { group: 'IPA Consonants', symbol: 'ɕ / ʑ', latex: '\\textipa{C} / \\textipa{\\textctz}', pkg: 'tipa', meaning: 'Voiceless and voiced alveolo-palatal sibilant fricatives.' },
      { group: 'IPA Consonants', symbol: 'ŋ / ɲ / ɳ', latex: '\\textipa{N} / \\textipa{\\textltailn} / \\textipa{\\:n}', pkg: 'tipa', meaning: 'Velar nasal (/ŋ/), palatal nasal (/ɲ/), and retroflex nasal (/ɳ/).' },
      { group: 'IPA Consonants', symbol: 'ʔ / ʕ / ħ', latex: '\\textipa{P} / \\textipa{Q} / \\textipa{\\textcrh}', pkg: 'tipa', meaning: 'Glottal stop (/ʔ/), voiced pharyngeal approximant/fricative (/ʕ/), and voiceless pharyngeal fricative (/ħ/).' },
      { group: 'IPA Consonants', symbol: 'q / χ / ʁ', latex: '\\textipa{q} / \\textipa{X} / \\textipa{K}', pkg: 'tipa', meaning: 'Voiceless uvular stop (/q/), voiceless uvular fricative (/χ/), and voiced uvular fricative (/ʁ/).' },
      { group: 'IPA Consonants', symbol: 'ɓ / ɗ / ɠ', latex: '\\textipa{\\!b} / \\textipa{\\!d} / \\textipa{\\!g}', pkg: 'tipa', meaning: 'Voiced bilabial, alveolar, and velar implosive stops (glottalic ingressive airstream).' },
      { group: 'IPA Consonants', symbol: 'pʼ / tʼ / kʼ / sʼ', latex: '\\textipa{p\'} / \\textipa{t\'} / \\textipa{k\'} / \\textipa{s\'}', pkg: 'tipa', meaning: 'Ejective obstruents produced with upward closure of the closed glottis (glottalic egressive).' },
      { group: 'IPA Consonants', symbol: 'ʘ / ǀ / ǃ / ǂ / ǁ', latex: '\\textipa{\\!o} / \\textipa{|} / \\textipa{!} / \\textipa{\\textdoublebarpipe} / \\textipa{||}', pkg: 'tipa', meaning: 'Bilabial, dental, alveolar, palatal, and lateral click consonants (lingual/velaric ingressive).' },
      { group: 'IPA Vowels', symbol: 'ə / ɛ / ɔ / ʌ', latex: '\\textipa{@} / \\textipa{E} / \\textipa{O} / \\textipa{2}', pkg: 'tipa', meaning: 'Mid central schwa (/ə/), open-mid front unrounded (/ɛ/), open-mid back rounded (/ɔ/), and open-mid back unrounded (/ʌ/).' },
      { group: 'IPA Vowels', symbol: 'y / ø / œ / ɯ', latex: '\\textipa{y} / \\textipa{\\o} / \\textipa{\\oe} / \\textipa{W}', pkg: 'tipa', meaning: 'Close front rounded (/y/), close-mid front rounded (/ø/), open-mid front rounded (/œ/), and close back unrounded (/ɯ/).' },
      { group: 'IPA Diacritics', symbol: 'tʰ / kʷ / tʲ / dⁿ', latex: 't\\super{h}, k\\super{w}, t\\super{j}, d\\super{n}', pkg: 'tipa', meaning: 'Secondary articulations: aspiration (ʰ), labialization (ʷ), palatalization (ʲ), and nasal release (ⁿ).' },
      { group: 'IPA Diacritics', symbol: 'n̩ / l̩ / aː / ã', latex: '\\textsyllabic{n}, a\\textlengthmark, \\~a', pkg: 'tipa', meaning: 'Syllabic consonant stroke (n̩), phonemic length mark (ː), and contrastive vowel nasalization (~).' },
      { group: 'Leipzig Glossing', symbol: '- / = / ~ / <>', latex: '- / = / \\textasciitilde{} / $\\langle\\rangle$', pkg: 'expex', meaning: 'Morpheme boundaries: `-` affix boundary, `=` clitic boundary, `~` reduplication boundary, `<...>` infixation.' },
      { group: 'Leipzig Glossing', symbol: 'ERG / ABS / NOM / ACC', latex: '\\textsc{erg}, \\textsc{abs}, \\textsc{nom}, \\textsc{acc}', pkg: 'Base LaTeX', meaning: 'Core morphosyntactic alignment case labels: Ergative (A), Absolutive (S/O), Nominative (S/A), Accusative (O).' },
      { group: 'Leipzig Glossing', symbol: 'PROX / OBV / LOG', latex: '\\textsc{prox}, \\textsc{obv}, \\textsc{log}', pkg: 'Base LaTeX', meaning: 'Discourse/reference tracking: Proximate (topical 3rd), Obviative (non-topical 4th person), and Logophoric (reported speaker coreference).' },
      { group: 'Leipzig Glossing', symbol: 'DIR / INV / SS / DS', latex: '\\textsc{dir}, \\textsc{inv}, \\textsc{ss}, \\textsc{ds}', pkg: 'Base LaTeX', meaning: 'Hierarchical & clause-chaining markers: Direct (A > P), Inverse (P > A), Same-Subject (SS), and Different-Subject (DS).' },
      { group: 'Leipzig Glossing', symbol: 'PFV / IPFV / MIR / EGO', latex: '\\textsc{pfv}, \\textsc{ipfv}, \\textsc{mir}, \\textsc{ego}', pkg: 'Base LaTeX', meaning: 'Aspect & epistemic markers: Perfective, Imperfective, Mirative (unprepared mind/surprise), and Egophoric (conjunct epistemic authority).' },
      { group: 'Ontology & DL', symbol: '⊑ / ⊒ / ≡', latex: '\\sqsubseteq / \\sqsupseteq / \\equiv', pkg: 'amssymb', meaning: 'OWL class inclusion (`rdfs:subClassOf`), superclass, and class equivalence (`owl:equivalentClass`).' },
      { group: 'Ontology & DL', symbol: '⊓ / ⊔ / ¬ / ⊥ / ⊤', latex: '\\sqcap / \\sqcup / \\neg / \\bot / \\top', pkg: 'amssymb', meaning: 'Description Logic constructors: Intersection, Union, Complement, Empty class, Universal class.' },
      { group: 'Ontology & DL', symbol: '∃R.C / ∀R.C', latex: '\\exists R.C / \\forall R.C', pkg: 'amssymb', meaning: 'OWL property restrictions: Existential quantification and Universal quantification.' },
      { group: 'Formal Semantics', symbol: '⟦ α ⟧^{M,g,w}', latex: '\\llbracket \\alpha \\rrbracket^{M,g,w}', pkg: 'stmaryrd', meaning: 'Denotation / interpretation function mapping linguistic expression α to its semantic value.' },
      { group: 'Formal Semantics', symbol: 'λx ∈ D_e . φ', latex: '\\lambda x \\in D_e . \\varphi', pkg: 'amsmath', meaning: 'Lambda abstraction operator defining a function from individuals x in domain D_e.' },
      { group: 'Formal Semantics', symbol: '→ / ↔ / ∧ / ∨', latex: '\\rightarrow / \\leftrightarrow / \\land / \\lor', pkg: 'amssymb', meaning: 'Propositional logic connectives: implication, biconditional, conjunction, disjunction.' },
      { group: 'Montague Grammar', symbol: 'FA / PM / PA / QR', latex: '\\text{FA}: \\llbracket \\alpha\\beta \\rrbracket = \\llbracket \\alpha \\rrbracket(\\llbracket \\beta \\rrbracket)', pkg: 'stmaryrd,amsmath', meaning: 'Montague compositional rules: Functional Application (FA), Predicate Modification (PM), Predicate Abstraction (PA), and Quantifier Raising (QR).' },
      { group: 'Montague Grammar', symbol: '⟨e,t⟩ / ⟨⟨e,t⟩,t⟩', latex: '\\langle e, t \\rangle / \\langle\\langle e, t \\rangle, t \\rangle', pkg: 'amsmath', meaning: 'Montague semantic types for 1-place predicates and generalized quantifiers.' },
      { group: 'Pregroup Grammar', symbol: 'n^r · n → 1', latex: 'n^{r} \\cdot n \\to 1', pkg: 'amsmath', meaning: 'Pregroup right-adjoint contraction cancelling a right adjoint against its base type.' },
      { group: 'Pregroup Grammar', symbol: 'n^l · n → 1 / n^{ll}', latex: 'n^{l} \\cdot n \\to 1 \\;/\\; n^{ll}', pkg: 'amsmath', meaning: 'Pregroup left-adjoint contraction and iterated double adjoint (n^{ll}) for long-distance extraction.' },
      { group: 'HPSG & Syntax', symbol: '[1], [2] / ⊕ / ⟨ ⟩', latex: '\\fbox{1} / \\oplus / \\langle \\rangle', pkg: 'amsmath', meaning: 'HPSG structure-sharing reentrancy tags, list append, and ordered valence lists.' }
    ],

    trees: [
      {
        name: 'Constituent Syntax Tree (forest)',
        command: '\\begin{forest} [CP [DP [\\textit{Subj}]] [C\' [C] [TP ...]]] \\end{forest}',
        pkg: '\\usepackage{forest}',
        shortcut: 'Alt+T',
        meaning: 'Hierarchical phrase-structure tree representing c-command, dominance, head-complement-specifier projections, and movement traces.'
      },
      {
        name: 'Bracketed Syntax Tree (qtree)',
        command: '\\Tree [.TP [.DP \\textit{Maria} ] [.VP [.V \\textit{saw} ] [.DP \\textit{Pedro} ] ] ]',
        pkg: '\\usepackage{qtree}',
        shortcut: 'Visual Builder',
        meaning: 'Standard linguistic bracketed tree format with optional roof triangles.'
      },
      {
        name: 'HPSG Sign Tree (Embedded AVMs)',
        command: '[S [NP \\left[\\begin{array}{ll} ... \\end{array}\\right]] [VP ...]]',
        pkg: '\\usepackage{forest,amsmath}',
        shortcut: 'Visual Builder',
        meaning: 'Constituent tree where nodes carry Attribute-Value Matrices and structure-sharing tags.'
      },
      {
        name: 'HPSG Derivation & Constraint AVM',
        command: '\\left[\\begin{array}{ll} \\textit{hd-comp-ph} \\\\ \\textsc{val|comps} & \\langle\\rangle \\end{array}\\right]',
        pkg: '\\usepackage{amsmath,amssymb}',
        shortcut: 'Alt+A',
        meaning: 'Typed feature structure modeling phrasal derivation steps or implicational grammatical constraints.'
      },
      {
        name: 'RRG Layered Structure of the Clause (LSC)',
        command: '[\\textsubscript{CLAUSE} [\\textsubscript{CORE} [\\textsubscript{ARG} NP] [\\textsubscript{NUC} PRED]]]',
        pkg: 'Base LaTeX',
        shortcut: 'Alt+R',
        meaning: 'Role and Reference Grammar clause tree separating Nucleus, Core, Periphery, and Clause.'
      },
      {
        name: 'CCG Proof-Style Derivation Tree',
        command: '\\infer[>]{S}{NP & \\infer[>]{S\\backslash NP}{(S\\backslash NP)/NP & NP}}',
        pkg: '\\usepackage{proof,amsmath}',
        shortcut: 'Visual Builder',
        meaning: 'Bottom-up combinatory proof tree combining directional slash categories.'
      },
      {
        name: 'Pregroup Under-Link Contraction Diagram (TikZ)',
        command: LATEX_SNIPPETS.pregroup,
        pkg: '\\usepackage{tikz,amsmath}',
        shortcut: 'Visual Builder',
        meaning: 'Algebraic pregroup reduction diagram linking left/right adjoints (n^r · n → 1, n^l · n → 1) with nested contraction cups.'
      },
      {
        name: 'Montague Grammar Compositional Proof (<e,t>, FA/PM/PA/QR)',
        command: LATEX_SNIPPETS.montague,
        pkg: '\\usepackage{ebproof,amsmath,amssymb,stmaryrd}',
        shortcut: 'Visual Builder',
        meaning: 'Bottom-up Montague derivation pairing semantic types (<e,t>, <<e,t>,t>) with λ-calculus denotations, Predicate Abstraction, and Quantifier Raising.'
      },
      {
        name: 'Interlinear Morpheme Gloss Block',
        command: '\\ex \\begingl \\gla ... // \\glb ... // \\glft `...\' // \\endgl \\xe',
        pkg: '\\usepackage{expex}',
        shortcut: 'Alt+G',
        meaning: 'Three-tier aligned linguistic example with morphemes, glosses, and translation.'
      },
      {
        name: 'Directed Graph & Quantitative Bar Graph',
        command: '\\begin{tikzpicture} ... \\end{tikzpicture} / \\begin{axis}[ybar]',
        pkg: '\\usepackage{tikz,pgfplots}',
        shortcut: 'Alt+N / Alt+B',
        meaning: 'TikZ graphs and pgfplots bar charts for semantic maps and typological distributions.'
      }
    ],

    functions: [
      { domain: 'Semantic Types (<e,t>)', name: 'Atomic Types: e, t, s, v', notation: 'e, t, s, v', meaning: 'Individuals, truth values, possible worlds/situations, and events.' },
      { domain: 'Semantic Types (<e,t>)', name: '1-Place Predicate', notation: '<e,t>', meaning: 'Function from individuals to truth values.' },
      { domain: 'Semantic Types (<e,t>)', name: '2-Place Predicate', notation: '<e,<e,t>>', meaning: 'Curried transitive predicate.' },
      { domain: 'Semantic Types (<e,t>)', name: 'Generalized Quantifier', notation: '<<e,t>,t>', meaning: 'Quantifier raising and scope resolution.' },
      { domain: 'Montague Grammar', name: 'FA / PM / PA / IFA / QR', notation: 'FA | PM | PA (λ_i) | QR', meaning: 'Functional Application, Predicate Modification, Predicate Abstraction, Intensional FA, and Quantifier Raising.' },
      { domain: 'Pregroup Grammar', name: 'Adjoint Contractions', notation: 'n^r · n → 1 | n^l · n → 1', meaning: 'Algebraic cancellation laws reducing lexical type sequences to sentence type s or identity 1.' },
      { domain: 'Pregroup Grammar', name: 'Double Adjoints (Extraction)', notation: 'q · s^l · n^{ll}', meaning: 'Iterated left/right adjoints licensing wh-fronting and long-distance dependencies without traces.' },
      { domain: 'CCG Combinators', name: 'Application, Composition, Type-Raising', notation: '> / < / >B / <B / >T', meaning: 'Directional combinatory rules for incremental parsing.' },
      { domain: 'Spreadsheet Functions', name: '=SUM / =AVERAGE / =IF', notation: 'Range & Conditional Ops', meaning: 'Spreadsheet aggregations and conditional branching.' }
    ]
  };

  const TEMPLATES = {
    document: {
      'Typological Research Article': `\\documentclass[11pt]{article}\n\\usepackage{tipa,expex,forest,amsmath,amssymb,tikz,pgfplots}\n\\title{Typological Analysis}\n\\author{Author}\n\\begin{document}\n\\maketitle\n\\section{Introduction}\n\n\\section{Data and Glosses}\n${LATEX_SNIPPETS.gloss}\n\\end{document}`
    },
    presentation: {
      'Conference Beamer Deck': `\\documentclass{beamer}\n\\usetheme{Madrid}\n\\usepackage{tipa,expex,forest,tikz,pgfplots}\n\\title{Conference Presentation}\n\\begin{document}\n\\frame{\\titlepage}\n\\begin{frame}{Syntactic Analysis}\n${LATEX_SNIPPETS.tree}\n\\end{frame}\n\\end{document}`
    }
  };

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function deliverLatex(onInsertLatex, options, tex, doc = null) {
    const clean = String(tex ?? '').trim();
    if (!clean) return;
    if (typeof onInsertLatex === 'function') {
      onInsertLatex(clean, doc);
      return;
    }
    if (options?.target && 'value' in options.target) {
      options.target.value = clean;
      options.target.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function renderIntoTarget(targetEl, builderFn, onInsertLatex, options = {}) {
    if (!targetEl || typeof builderFn !== 'function') return false;
    const wrapper = document.createElement('div');
    wrapper.className = 'card';
    wrapper.style.cssText = 'border-left:4px solid #0284c7;margin-top:8px;';
    wrapper.innerHTML = `
      <div class="row" style="justify-content:space-between;margin-bottom:8px;">
        <strong>${escHtml(options.title || 'Visual LaTeX Builder')}</strong>
        <div class="row" style="gap:6px;">
          <button type="button" class="btn slx-embed-insert">Insert LaTeX</button>
          <button type="button" class="btn ghost slx-embed-close">Done</button>
        </div>
      </div>
      <div class="slx-embed-host"></div>
    `;
    targetEl.innerHTML = '';
    targetEl.appendChild(wrapper);

    let latestTex = '';
    let latestDoc = null;
    let ctrl = null;
    ctrl = builderFn(wrapper.querySelector('.slx-embed-host'), (tex, doc) => {
      latestTex = tex;
      if (doc) latestDoc = doc;
    });

    wrapper.querySelector('.slx-embed-insert').onclick = () => {
      if (!latestTex && ctrl?.getDoc && window.SyntaxLatexExporter?.exportLatex) {
        latestDoc = ctrl.getDoc();
        latestTex = window.SyntaxLatexExporter.exportLatex(latestDoc);
      }
      deliverLatex(onInsertLatex, options, latestTex, latestDoc);
    };
    wrapper.querySelector('.slx-embed-close').onclick = () => {
      ctrl?.destroy?.();
      wrapper.remove();
    };
    return true;
  }

  function openFallbackModal(title, renderBodyFn, onInsertLatex, options = {}) {
    if (typeof document === 'undefined') return false;
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    let latestTex = '';
    let latestDoc = null;

    modal.innerHTML = `
      <div class="modal-box" style="max-width:1120px;height:84vh;display:flex;flex-direction:column;">
        <div id="topbar">
          <strong>${escHtml(title)}</strong>
          <div class="row">
            <button type="button" class="btn" id="slx-m-insert">Insert LaTeX</button>
            <button type="button" class="btn danger" id="slx-m-close">Close</button>
          </div>
        </div>
        <div id="slx-m-host" style="flex:1;overflow:auto;padding:12px;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const ctrl = renderBodyFn(modal.querySelector('#slx-m-host'), (tex, doc) => {
      latestTex = tex;
      if (doc) latestDoc = doc;
    });

    modal.querySelector('#slx-m-close').onclick = () => {
      ctrl?.destroy?.();
      modal.remove();
    };
    modal.querySelector('#slx-m-insert').onclick = () => {
      if (!latestTex && ctrl?.getDoc && window.SyntaxLatexExporter?.exportLatex) {
        latestDoc = ctrl.getDoc();
        latestTex = window.SyntaxLatexExporter.exportLatex(latestDoc);
      }
      deliverLatex(onInsertLatex, options, latestTex, latestDoc);
      ctrl?.destroy?.();
      modal.remove();
    };
    return true;
  }

  /**
   * Launches the 7-Formalism VisualSyntaxStudio (HPSG, RRG, MP/PSG, CCG, Pregroup,
   * Montague <e,t>, CxG) with full LaTeX export and parser constraint compilation.
   * Supports callback insertion, optional inline target embedding, and legacy VisualTreeStudio fallback.
   */
  function openVisualStructureBuilder(onInsertLatex, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const handleInsert = (tex, doc) => deliverLatex(onInsertLatex, opts, tex, doc);

    // Auto-migrate legacy tree if provided
    let initialDoc = opts.initialDoc || null;
    if (!initialDoc && opts.initialTree && window.VisualSyntaxSchema?.migrateFromLegacyTree) {
      initialDoc = window.VisualSyntaxSchema.migrateFromLegacyTree(opts.initialTree, {
        formalism: opts.initialFormalism,
        scopeKey: opts.scopeKey
      });
    }

    const studioOpts = {
      workspaceType: opts.workspaceType || 'research',
      scopeKey: opts.scopeKey || '',
      targetObject: opts.targetObject || null,
      parser: opts.parser || null,
      initialFormalism: opts.initialFormalism || 'hpsg',
      initialDoc,
      onInsertLatex: handleInsert,
      onConstraintCompiled: opts.onConstraintCompiled || null,
      onSave: opts.onSave || null
    };

    // 1. Inline embedding via VisualSyntaxStudio.render
    if (opts.target && !opts.forceModal && window.VisualSyntaxStudio?.render) {
      return renderIntoTarget(
        opts.target,
        (host, setTex) =>
          window.VisualSyntaxStudio.render(host, {
            ...studioOpts,
            onInsertLatex: (tex, doc) => {
              setTex(tex, doc);
              handleInsert(tex, doc);
            }
          }),
        handleInsert,
        { ...opts, title: opts.title || '🌳 Visual Syntax Creator (7 Formalisms)' }
      );
    }

    // 2. Full modal via VisualSyntaxStudio.openModal
    if (window.VisualSyntaxStudio?.openModal) {
      window.VisualSyntaxStudio.openModal(studioOpts);
      return true;
    }

    // 3. Fallback to VisualTreeStudio facade
    if (window.VisualTreeStudio?.openModal) {
      window.VisualTreeStudio.openModal({ ...studioOpts, onInsertLatex: handleInsert });
      return true;
    }

    if (window.VisualTreeStudio?.render) {
      return openFallbackModal(
        opts.title || '🌲 Visual Tree / HPSG Builder',
        (host, setTex) => window.VisualTreeStudio.render(host, opts.initialTree || null, (_t, tex) => setTex(tex)),
        handleInsert,
        opts
      );
    }

    deliverLatex(onInsertLatex, opts, LATEX_SNIPPETS.tree);
    return false;
  }

  /**
   * Companion helper for VisualMathStudio supporting callback insertion,
   * optional inline target embedding, and modal fallback.
   */
  function openVisualMathBuilder(onInsertLatex, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const handleInsert = (tex) => deliverLatex(onInsertLatex, opts, tex);
    const mathApi = window.VisualMathStudio;
    const baseModel = opts.initialModel || mathApi?.createDefaultModel?.() || null;

    if (opts.target && !opts.forceModal && mathApi?.render) {
      return renderIntoTarget(
        opts.target,
        (host, setTex) => mathApi.render(host, baseModel, (_m, tex) => setTex(tex)),
        handleInsert,
        { ...opts, title: opts.title || '∑ Visual Math & Code Builder' }
      );
    }

    if (window.OfficeLatexBridge?.openVisualMathModal) {
      return window.OfficeLatexBridge.openVisualMathModal(baseModel, handleInsert);
    }

    if (mathApi?.openModal) {
      mathApi.openModal(baseModel, handleInsert);
      return true;
    }

    if (mathApi?.render) {
      return openFallbackModal(
        opts.title || '∑ Visual Math & Code Builder',
        (host, setTex) => mathApi.render(host, baseModel, (_m, tex) => setTex(tex)),
        handleInsert,
        opts
      );
    }

    deliverLatex(onInsertLatex, opts, 'f(x) = x^2');
    return false;
  }

  function openExtendedKeyModal(onInsertLatex, options = {}) {
    if (typeof document === 'undefined') return false;
    const opts = options && typeof options === 'object' ? options : {};
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:920px;height:80vh;display:flex;flex-direction:column;">
        <div id="topbar">
          <strong>🔑 Extended LaTeX, IPA, Logic, Pregroup & Montague Key</strong>
          <button type="button" class="btn danger" id="slx-ek-close">Close</button>
        </div>
        <div style="padding:14px;overflow:auto;">
          <input id="slx-ek-q" placeholder="Filter symbols, trees, Pregroup, Montague, or functions..." style="width:100%;margin-bottom:10px;" />
          <div id="slx-ek-list"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#slx-ek-close').onclick = () => modal.remove();

    const rows = [
      ...EXTENDED_KEY.symbols.map((s) => ({ title: `${s.symbol} (${s.group})`, code: s.latex, desc: s.meaning })),
      ...EXTENDED_KEY.trees.map((t) => ({ title: t.name, code: t.command, desc: t.meaning })),
      ...EXTENDED_KEY.functions.map((f) => ({ title: `${f.name} [${f.notation}]`, code: f.notation, desc: f.meaning }))
    ];

    const draw = () => {
      const q = modal.querySelector('#slx-ek-q').value.trim().toLowerCase();
      const filtered = rows.filter((r) => !q || `${r.title} ${r.code} ${r.desc}`.toLowerCase().includes(q));
      modal.querySelector('#slx-ek-list').innerHTML = filtered
        .map(
          (r) => `
          <div class="card" style="padding:9px 12px;margin-bottom:7px;">
            <div class="row" style="justify-content:space-between;">
              <strong>${escHtml(r.title)}</strong>
              <button type="button" class="btn ghost slx-ek-ins" data-code="${escHtml(r.code)}" style="padding:2px 8px;font-size:11px;">Insert</button>
            </div>
            <div class="mono" style="font-size:11.5px;margin:4px 0;white-space:pre-wrap;">${escHtml(r.code)}</div>
            <div style="font-size:12px;color:var(--muted);">${escHtml(r.desc)}</div>
          </div>`
        )
        .join('');
      modal.querySelectorAll('.slx-ek-ins').forEach((b) => {
        b.onclick = () => {
          deliverLatex(onInsertLatex, opts, b.dataset.code);
          modal.remove();
        };
      });
    };
    modal.querySelector('#slx-ek-q').oninput = draw;
    draw();
    return true;
  }

  function attachShortcuts(textarea) {
    textarea.addEventListener('keydown', (e) => {
      const combos = [];
      if (e.ctrlKey || e.metaKey) combos.push('Ctrl');
      if (e.altKey) combos.push('Alt');
      if (e.shiftKey) combos.push('Shift');
      if (!['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
        combos.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
      }
      const keyStr = combos.join('+').toLowerCase();

      const map = {
        'sc-tree': LATEX_SNIPPETS.tree,
        'sc-rrg': LATEX_SNIPPETS.rrg,
        'sc-avm': LATEX_SNIPPETS.avm,
        'sc-pregroup': LATEX_SNIPPETS.pregroup,
        'sc-montague': LATEX_SNIPPETS.montague,
        'sc-gloss': LATEX_SNIPPETS.gloss,
        'sc-graph': LATEX_SNIPPETS.graph,
        'sc-bar': LATEX_SNIPPETS.bargraph
      };
      const found = StudioStore.get().shortcuts.find((s) => s.keys.toLowerCase() === keyStr && map[s.id]);
      if (found) {
        e.preventDefault();
        const s = textarea.selectionStart;
        const inserted = map[found.id];
        textarea.value = textarea.value.slice(0, s) + inserted + textarea.value.slice(textarea.selectionEnd);
        textarea.selectionStart = textarea.selectionEnd = s + inserted.length;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  }

  return {
    LATEX_SNIPPETS,
    EXTENDED_KEY,
    TEMPLATES,
    openVisualStructureBuilder,
    openVisualMathBuilder,
    openExtendedKeyModal,
    openModal: openExtendedKeyModal,
    attachShortcuts
  };
})();