// web/app/studio_latex.js
window.StudioLatex = (() => {
  const LATEX_SNIPPETS = {
    tree: `\\begin{forest}\n[CP\n  [DP [\\textit{Subject}]]\n  [C'\n    [C]\n    [TP [T] [VP [V] [DP [\\textit{Object}]]]]\n  ]\n]\n\\end{forest}`,
    rrg: `% Role and Reference Grammar (RRG) Layered Structure of the Clause\n\\begin{tabular}{l l}\n\\textbf{CLAUSE} & [\\textsubscript{CORE} [\\textsubscript{ARG} NP] [\\textsubscript{NUC} PRED] [\\textsubscript{ARG} NP]] \\\\\n\\textbf{OPERATOR PROJECTION} & $\\langle\\textsubscript{IF} \\text{DEC} \\langle\\textsubscript{TNS} \\text{PST} \\langle\\textsubscript{ASP} \\text{PFV}\\rangle\\rangle\\rangle$\n\\end{tabular}`,
    avm: `% HPSG Attribute-Value Matrix (AVM)\n\\left[\\begin{array}{ll}\n\\textsc{phon} & \\langle \\text{word} \\rangle \\\\\n\\textsc{synsem|loc} & \\left[\\begin{array}{ll}\n  \\textsc{cat|head} & \\textit{verb} \\\\\n  \\textsc{val|subj} & \\langle \\text{NP}[\\textit{nom}] \\rangle \\\\\n  \\textsc{val|comps} & \\langle \\text{NP}[\\textit{acc}] \\rangle\n\\end{array}\\right]\n\\end{array}\\right]`,
    gloss: `\\ex\n\\begingl\n\\gla Morpheme-1 Morpheme-2 //\n\\glb \\textsc{3sg.erg}-stem \\textsc{obj}-3\\textsc{sg.abs} //\n\\glft \`Free translation.' //\n\\endgl\n\\xe`,
    graph: `\\begin{tikzpicture}[node distance=2.5cm, auto]\n  \\node (A) [draw, rounded corners] {Agent};\n  \\node (P) [draw, rounded corners, right of=A] {Patient};\n  \\draw[->] (A) -- node {\\textsc{caus}} (P);\n\\end{tikzpicture}`,
    bargraph: `\\begin{tikzpicture}\n\\begin{axis}[ybar, symbolic x coords={SOV,SVO,VSO,VOS,OVS,OSV}, xtick=data, ylabel={Languages}]\n  \\addplot coordinates {(SOV,565) (SVO,488) (VSO,95) (VOS,25) (OVS,11) (OSV,4)};\n\\end{axis}\n\\end{tikzpicture}`
  };

  // ==================== EXTENDED KEY: SYMBOLS, TREES & FUNCTIONS ====================
  const EXTENDED_KEY = {
    symbols: [
      // IPA Consonants & Vowels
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

      // Leipzig Glossing & Morphosyntax Symbols
      { group: 'Leipzig Glossing', symbol: '- / = / ~ / <>', latex: '- / = / \\textasciitilde{} / $\\langle\\rangle$', pkg: 'expex', meaning: 'Morpheme boundaries: `-` affix boundary, `=` clitic boundary, `~` reduplication boundary, `<...>` infixation.' },
      { group: 'Leipzig Glossing', symbol: 'ERG / ABS / NOM / ACC', latex: '\\textsc{erg}, \\textsc{abs}, \\textsc{nom}, \\textsc{acc}', pkg: 'Base LaTeX', meaning: 'Core morphosyntactic alignment case labels: Ergative (A), Absolutive (S/O), Nominative (S/A), Accusative (O).' },
      { group: 'Leipzig Glossing', symbol: 'PROX / OBV / LOG', latex: '\\textsc{prox}, \\textsc{obv}, \\textsc{log}', pkg: 'Base LaTeX', meaning: 'Discourse/reference tracking: Proximate (topical 3rd), Obviative (non-topical 4th person), and Logophoric (reported speaker coreference).' },
      { group: 'Leipzig Glossing', symbol: 'DIR / INV / SS / DS', latex: '\\textsc{dir}, \\textsc{inv}, \\textsc{ss}, \\textsc{ds}', pkg: 'Base LaTeX', meaning: 'Hierarchical & clause-chaining markers: Direct (A > P), Inverse (P > A), Same-Subject (SS), and Different-Subject (DS).' },
      { group: 'Leipzig Glossing', symbol: 'PFV / IPFV / MIR / EGO', latex: '\\textsc{pfv}, \\textsc{ipfv}, \\textsc{mir}, \\textsc{ego}', pkg: 'Base LaTeX', meaning: 'Aspect & epistemic markers: Perfective, Imperfective, Mirative (unprepared mind/surprise), and Egophoric (conjunct epistemic authority).' },

      // Ontology, Description Logic & Formal Semantics Symbols
      { group: 'Ontology & DL', symbol: '⊑ / ⊒ / ≡', latex: '\\sqsubseteq / \\sqsupseteq / \\equiv', pkg: 'amssymb', meaning: 'OWL class inclusion (`rdfs:subClassOf`: every instance of A is an instance of B), superclass, and class equivalence (`owl:equivalentClass`).' },
      { group: 'Ontology & DL', symbol: '⊓ / ⊔ / ¬ / ⊥ / ⊤', latex: '\\sqcap / \\sqcup / \\neg / \\bot / \\top', pkg: 'amssymb', meaning: 'Description Logic constructors: Intersection (`owl:intersectionOf`), Union (`owl:unionOf`), Complement (`owl:complementOf`), Empty class (`owl:Nothing`), Universal class (`owl:Thing`).' },
      { group: 'Ontology & DL', symbol: '∃R.C / ∀R.C', latex: '\\exists R.C / \\forall R.C', pkg: 'amssymb', meaning: 'OWL property restrictions: Existential quantification (`owl:someValuesFrom`) and Universal quantification (`owl:allValuesFrom`).' },
      { group: 'Formal Semantics', symbol: '⟦ α ⟧^{M,g,w}', latex: '\\llbracket \\alpha \\rrbracket^{M,g,w}', pkg: 'stmaryrd', meaning: 'Denotation / interpretation function mapping linguistic expression α to its semantic value given model M, assignment g, and possible world w.' },
      { group: 'Formal Semantics', symbol: 'λx ∈ D_e . φ', latex: '\\lambda x \\in D_e . \\varphi', pkg: 'amsmath', meaning: 'Lambda abstraction operator defining a function from individuals x in domain D_e to truth value or predicate φ.' },
      { group: 'Formal Semantics', symbol: '→ / ↔ / ∧ / ∨', latex: '\\rightarrow / \\leftrightarrow / \\land / \\lor', pkg: 'amssymb', meaning: 'Propositional logic connectives: Material implication, biconditional, conjunction, and disjunction.' },
      { group: 'HPSG & Syntax', symbol: '[1], [2] / ⊕ / ⟨ ⟩', latex: '\\fbox{1} / \\oplus / \\langle \\rangle', pkg: 'amsmath', meaning: 'HPSG structure-sharing reentrancy tags (`[1]`), list append (`⊕`), and ordered valence lists (`< >`).' }
    ],

    trees: [
      {
        name: 'Constituent Syntax Tree (forest)',
        command: '\\begin{forest} [CP [DP [\\textit{Subj}]] [C\' [C] [TP ...]]] \\end{forest}',
        pkg: '\\usepackage{forest}',
        shortcut: 'Alt+T',
        meaning: 'Hierarchical phrase-structure tree representing c-command, dominance, head-complement-specifier projections, and movement traces (`t_i`). Each `[Label ...]` pair creates a mother node dominating its enclosed daughter subtrees.'
      },
      {
        name: 'Bracketed Syntax Tree (qtree)',
        command: '\\Tree [.TP [.DP \\textit{Maria} ] [.VP [.V \\textit{saw} ] [.DP \\textit{Pedro} ] ] ]',
        pkg: '\\usepackage{qtree}',
        shortcut: 'Visual Builder',
        meaning: 'Standard linguistic bracketed tree format where `[.XP ... ]` denotes a non-terminal phrase node and `\\qroof{...}.` draws a triangle over unanalyzed constituent structure.'
      },
      {
        name: 'HPSG Sign Tree (Embedded AVMs)',
        command: '[S [NP \\left[\\begin{array}{ll} ... \\end{array}\\right]] [VP ...]]',
        pkg: '\\usepackage{forest,amsmath}',
        shortcut: 'Visual Builder',
        meaning: 'Constituent tree where every mother and daughter node carries an Attribute-Value Matrix (`SYNSEM|LOC|CAT|HEAD`, `VAL|SUBJ`, `VAL|COMPS`). Structure-sharing tags (`[1]`, `[2]`) show how head features project from `Head-Dtr` to Mother (Head Feature Principle) and how arguments cancel off valence lists.'
      },
      {
        name: 'HPSG Derivation & Constraint AVM',
        command: '\\left[\\begin{array}{ll} \\textit{hd-comp-ph} \\\\ \\textsc{val|comps} & \\langle\\rangle \\end{array}\\right]',
        pkg: '\\usepackage{amsmath,amssymb}',
        shortcut: 'Alt+A',
        meaning: 'Typed feature structure modeling either (a) a phrasal derivation step governed by Immediate Dominance Schemas (`Head-Complement`, `Head-Subject`, `Head-Filler`) or (b) an implicational grammatical constraint (`Antecedent => Consequent`) restricting well-formed signs in a language.'
      },
      {
        name: 'RRG Layered Structure of the Clause (LSC)',
        command: '[\\textsubscript{CLAUSE} [\\textsubscript{CORE} [\\textsubscript{ARG} NP] [\\textsubscript{NUC} PRED]]]',
        pkg: 'Base LaTeX',
        shortcut: 'Alt+R',
        meaning: 'Role and Reference Grammar non-derivational clause tree separating the **Nucleus** (predicate), **Core** (nucleus + core arguments), **Periphery** (adjuncts), and **Clause**, paired with an **Operator Projection** (`IF`, `Tense`, `Aspect`, `Modality`).'
      },
      {
        name: 'CCG Proof-Style Derivation Tree',
        command: '\\infer[>]{S}{NP & \\infer[>]{S\\backslash NP}{(S\\backslash NP)/NP & NP}}',
        pkg: '\\usepackage{proof,amsmath}',
        shortcut: 'Visual Builder',
        meaning: 'Bottom-up combinatory proof tree where horizontal inference lines combine adjacent lexical slash categories (`X/Y` and `Y`) via directional rules (`>`, `<`, `>B`, `<B`, `>T`, `<T`, `>S`) to derive a complete clause (`S`).'
      },
      {
        name: 'Interlinear Morpheme Gloss Block',
        command: '\\ex \\begingl \\gla ... // \\glb ... // \\glft `...\' // \\endgl \\xe',
        pkg: '\\usepackage{expex}',
        shortcut: 'Alt+G',
        meaning: 'Three-tier aligned linguistic example: `\\gla` displays segmented object-language morphemes, `\\glb` aligns word-by-word grammatical glosses beneath them, and `\\glft` gives the idiomatic translation.'
      },
      {
        name: 'Directed Graph & Quantitative Bar Graph',
        command: '\\begin{tikzpicture} ... \\end{tikzpicture} / \\begin{axis}[ybar]',
        pkg: '\\usepackage{tikz,pgfplots}',
        shortcut: 'Alt+N / Alt+B',
        meaning: 'TikZ node-and-edge diagrams model semantic maps, grammaticalization pathways, and ontology class hierarchies; `pgfplots` `ybar` axes render cross-linguistic frequency distributions.'
      }
    ],

    functions: [
      // Heim & Kratzer Semantic Types & Composition Functions
      { domain: 'Semantic Types (<e,t>)', name: 'Atomic Types: e, t, s, v', notation: 'e, t, s, v', meaning: '`e` = domain of individuals/entities; `t` = domain of truth values (`{0, 1}`); `s` = domain of possible worlds/situations; `v` = domain of events.' },
      { domain: 'Semantic Types (<e,t>)', name: '1-Place Predicate / Intransitive Verb', notation: '<e,t>', meaning: 'Function from individuals (`e`) to truth values (`t`), i.e., characteristic function of a set of individuals (common nouns, adjectives, intransitive VPs).' },
      { domain: 'Semantic Types (<e,t>)', name: '2-Place Predicate / Transitive Verb', notation: '<e,<e,t>>', meaning: 'Curried function taking an internal argument (`e`) and returning a 1-place predicate (`<e,t>`) that takes the external argument (`e`) to yield `t`.' },
      { domain: 'Semantic Types (<e,t>)', name: 'Generalized Quantifier (DP)', notation: '<<e,t>,t>', meaning: 'Function from 1-place predicates (`<e,t>`) to truth values (`t`) (e.g., "every linguist", "some language"), enabling quantifier raising and scope resolution.' },
      { domain: 'Semantic Types (<e,t>)', name: 'Intersective / Subsective Modifier', notation: '<<e,t>,<e,t>>', meaning: 'Function mapping a predicate (`<e,t>`) to a modified predicate (`<e,t>`) (attributive adjectives, VP adverbs, prepositional modifiers).' },
      { domain: 'Semantic Types (<e,t>)', name: 'Intensional Property / Attitude Complement', notation: '<s,<e,t>> / <s,t>', meaning: 'Function from possible worlds (`s`) to extensions (`<e,t>` or `t`), used under attitude verbs ("believe", "want") and modals.' },
      { domain: 'Semantic Composition', name: 'FA — Functional Application', notation: '<α,β> + α → β', meaning: 'Core recursive semantic rule: if daughter A denotes a function of type `<α,β>` and daughter B denotes an argument of type `α`, the mother denotes `⟦A⟧(⟦B⟧)` of type `β`.' },
      { domain: 'Semantic Composition', name: 'PM — Predicate Modification', notation: '<e,t> + <e,t> → <e,t>', meaning: 'Composes two sister predicates of type `<e,t>` (such as an adjective and a noun) into a conjoined predicate `λx. ⟦A⟧(x) ∧ ⟦B⟧(x)` of type `<e,t>`.' },
      { domain: 'Semantic Composition', name: 'PA — Predicate Abstraction (λ-Binder)', notation: 'λi + τ → <e,τ>', meaning: 'Binds a movement trace or pronoun index `i` across a subtree of type `τ`, abstracting over variable `x_i` to produce a function `λx_i. ⟦α⟧^{g[i→x]}` of type `<e,τ>`.' },
      { domain: 'Semantic Composition', name: 'IFA — Intensional Functional Application', notation: '<<s,α>,β> + α → β', meaning: 'Feeds the intension `λw. ⟦B⟧^w` (type `<s,α>`) of a sister node into an intensional operator of type `<<s,α>,β>`.' },

      // Recursive CCG Combinators
      { domain: 'CCG Combinators', name: 'Forward & Backward Application (> / <)', notation: 'X/Y + Y ⇒ X  |  Y + X\\Y ⇒ X', meaning: 'Applies a forward-looking functor `X/Y` to a right-adjacent argument `Y` (`>`), or a backward-looking functor `X\\Y` to a left-adjacent argument `Y` (`<`).' },
      { domain: 'CCG Combinators', name: 'Harmonic Composition (>B / <B)', notation: 'X/Y + Y/Z ⇒ X/Z  |  Y\\Z + X\\Y ⇒ X\\Z', meaning: 'Composes two functors with matching slash directionality so an incomplete constituent can combine before its inner argument `Z` is saturated.' },
      { domain: 'CCG Combinators', name: 'Crossed Composition (>B× / <B×)', notation: 'X/Y + Y\\Z ⇒ X\\Z  |  Y/Z + X\\Y ⇒ X/Z', meaning: 'Composes two functors with opposite slash directions, accounting for scrambling, heavy-NP shift, and non-peripheral extraction.' },
      { domain: 'CCG Combinators', name: 'Generalized Composition (>B^n / <B^n)', notation: 'X/Y + (Y/Z₁).../Zₙ ⇒ (X/Z₁).../Zₙ', meaning: 'Recursive $n$-ary composition peeling up to $n$ curried arguments off the secondary functor while preserving all inner slash directions.' },
      { domain: 'CCG Combinators', name: 'Forward & Backward Type-Raising (>T / <T)', notation: 'X ⇒ T/(T\\X)  |  X ⇒ T\\(T/X)', meaning: 'Lifts an argument category `X` (such as `NP`) into a higher-order function over predicates `T\\X` (such as `S/(S\\NP)`), enabling incremental left-to-right parsing and non-constituent coordination.' },
      { domain: 'CCG Combinators', name: 'Harmonic & Crossed Substitution (>S / <S / >S×)', notation: '(X/Y)/Z + Y/Z ⇒ X/Z', meaning: 'Binds a shared trailing argument `Z` across two functors simultaneously (used for parasitic gaps and across-the-board extraction).' },
      { domain: 'CCG Combinators', name: 'Coordination (<&>)', notation: 'X + conj + X ⇒ X', meaning: 'Conjoins any two constituents of identical syntactic and semantic category `X` into a single constituent of category `X`.' },

      // Excel-Style Spreadsheet Functions
      { domain: 'Spreadsheet Functions', name: '=SUM(A1:A10) / =AVERAGE(A1:A10)', notation: 'Numeric Range Aggregation', meaning: 'Computes the arithmetic total (`=SUM`) or arithmetic mean (`=AVERAGE`) of all numeric cells in a rectangular cell range.' },
      { domain: 'Spreadsheet Functions', name: '=MEDIAN(A1:A10) / =STDEV(A1:A10)', notation: 'Statistical Distribution', meaning: 'Computes the 50th-percentile median (`=MEDIAN`) or sample standard deviation (`=STDEV`) across a typological measurement column.' },
      { domain: 'Spreadsheet Functions', name: '=MIN(A1:A10) / =MAX(A1:A10)', notation: 'Extrema Lookup', meaning: 'Returns the smallest (`=MIN`) or largest (`=MAX`) numeric value in the specified range.' },
      { domain: 'Spreadsheet Functions', name: '=COUNT(A1:A10) / =COUNTA(A1:A10)', notation: 'Cell Counting', meaning: '`=COUNT` counts cells containing numbers; `=COUNTA` counts all non-empty cells (including text labels, morphemes, and language names).' },
      { domain: 'Spreadsheet Functions', name: '=IF(cond, true_val, false_val)', notation: 'Conditional Branching', meaning: 'Evaluates a logical comparison (e.g., `=IF(C2>25, "Large", "Average")`) and returns `true_val` when true or `false_val` when false.' },
      { domain: 'Spreadsheet Functions', name: '=ROUND(x, n) / =ABS(x) / =SQRT(x) / =LOG(x)', notation: 'Scalar Math & Rounding', meaning: 'Rounds `x` to `n` decimal places (`=ROUND`), takes absolute value (`=ABS`), square root (`=SQRT`), base-10 logarithm (`=LOG`), or natural log (`=LN`).' }
    ]
  };

  const TEMPLATES = {
    document: {
      'Typological Research Article': `\\documentclass[11pt]{article}\n\\usepackage{tipa,expex,forest,amsmath,amssymb,tikz,pgfplots}\n\\title{Typological Analysis}\n\\author{Author}\n\\begin{document}\n\\maketitle\n\\section{Introduction}\n\n\\section{Data and Glosses}\n${LATEX_SNIPPETS.gloss}\n\\end{document}` }, presentation: { 'Conference Beamer Deck': `\\documentclass{beamer}\n\\usetheme{Madrid}\n\\usepackage{tipa,expex,forest,tikz,pgfplots}\n\\title{Conference Presentation}\n\\begin{document}\n\\frame{\\titlepage}\n\\begin{frame}{Syntactic Analysis}\n${LATEX_SNIPPETS.tree}\n\\end{frame}\n\\end{document}`
    }
  };

  function openVisualStructureBuilder(onInsertLatex) {
    if (window.VisualTreeStudio?.openModal) {
      window.VisualTreeStudio.openModal(onInsertLatex);
    }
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

  return { LATEX_SNIPPETS, EXTENDED_KEY, TEMPLATES, openVisualStructureBuilder, attachShortcuts };
})();