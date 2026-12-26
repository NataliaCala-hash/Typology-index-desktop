// web/app/visual_syntax_schema.js
// Canonical JSON Schema, Validator, Legacy VisualTreeStudio Migrator,
// Graph Helpers & Starter Presets for the 7-Formalism Visual Syntax Creator:
//   HPSG | RRG | MP/PSG | CCG | Pregroup Grammar | Montague (<e,t>) | CxG
// Includes complex fusional morphology tiers, movement/binding/LDD edges,
// and HPSG grammatical / phonotactic / information-structural constraint metadata.

window.VisualSyntaxSchema = (() => {
  const SCHEMA_VERSION = '2.0.0';

  const FORMALISMS = Object.freeze([
    'hpsg',
    'rrg',
    'mp',
    'ccg',
    'pregroup',
    'montague',
    'cxg'
  ]);

  const FORMALISM_META = Object.freeze({
    hpsg: {
      id: 'hpsg',
      label: 'HPSG (AVM & Sign Trees)',
      layout: 'tree-top-down',
      defaultLatex: 'hpsg-avm'
    },
    rrg: {
      id: 'rrg',
      label: 'RRG (Layered Constituent + Operator)',
      layout: 'rrg-dual',
      defaultLatex: 'forest'
    },
    mp: {
      id: 'mp',
      label: 'Minimalist Program / PSG',
      layout: 'tree-top-down',
      defaultLatex: 'forest'
    },
    ccg: {
      id: 'ccg',
      label: 'CCG (Combinatory Categorial)',
      layout: 'proof-bottom-up',
      defaultLatex: 'ccg'
    },
    pregroup: {
      id: 'pregroup',
      label: 'Pregroup Grammar (Algebraic Cups)',
      layout: 'pregroup-linear',
      defaultLatex: 'pregroup'
    },
    montague: {
      id: 'montague',
      label: 'Montague Grammar (<e,t> & λ)',
      layout: 'proof-bottom-up',
      defaultLatex: 'montague'
    },
    cxg: {
      id: 'cxg',
      label: 'Construction Grammar (CxG)',
      layout: 'cxg-boxes',
      defaultLatex: 'cxg'
    }
  });

  const EDGE_TYPES = Object.freeze([
    'dominance',
    'movement',
    'agree',
    'binding',
    'slash-percolation',
    'operator-link',
    'pregroup-cup',
    'lambda-bind'
  ]);

  const CONSTRAINT_DOMAINS = Object.freeze([
    'grammar',
    'phonotactics',
    'info-structure'
  ]);

  const CONSTRAINT_OPERATORS = Object.freeze([
    'REQUIRE',
    'FORBID',
    'BOOST',
    'SELECT',
    'MAP'
  ]);

  const MONTAGUE_COMP_RULES = Object.freeze([
    'FA',
    'PM',
    'PA',
    'IFA',
    'FC',
    'QR',
    'Type-Shift',
    'Non-Branching',
    'Lex'
  ]);

  let uidCounter = 1;
  function nextId(prefix = 'vs') {
    return `${prefix}-${Date.now()}-${uidCounter++}`;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // ==================== PRIMITIVE CONSTRUCTORS ====================

  function createAvm(typeName = 'sign', rows = [], tag = '') {
    return {
      type: String(typeName || 'sign'),
      tag: String(tag || ''),
      rows: (Array.isArray(rows) ? rows : []).map((r) => ({
        attr: String(r?.attr || 'ATTR').toUpperCase(),
        valType: r?.valType === 'avm' || r?.valType === 'list' ? r.valType : 'atom',
        value: r?.value !== undefined && r?.value !== null ? String(r.value) : '',
        tag: String(r?.tag || ''),
        subAvm: r?.valType === 'avm' && r?.subAvm ? createAvm(r.subAvm.type, r.subAvm.rows, r.subAvm.tag) : null
      }))
    };
  }

  function createPregroupAtom(base = 'n', adjoints = []) {
    const cleanAdjs = (Array.isArray(adjoints) ? adjoints : [])
      .map((a) => String(a || '').toLowerCase())
      .filter((a) => a === 'l' || a === 'r');
    return {
      base: String(base || 'n').trim(),
      adjoints: cleanAdjs
    };
  }

  function createMontagueSpec(spec = {}) {
    return {
      semType: String(spec.semType || '').trim(),
      lambdaExpr: String(spec.lambdaExpr || '').trim(),
      compRule: String(spec.compRule || '').trim()
    };
  }

  function createFusionalMorphology(spec = {}) {
    const features = Array.isArray(spec.fusionalFeatures)
      ? spec.fusionalFeatures.map((f) => String(f).trim().toUpperCase()).filter(Boolean)
      : String(spec.fusionalFeatures || '')
          .split(/[.,;\s]+/)
          .map((f) => f.trim().toUpperCase())
          .filter(Boolean);

    const morphemes = Array.isArray(spec.morphemes)
      ? spec.morphemes.map((m) => String(m).trim()).filter(Boolean)
      : spec.surface
      ? [String(spec.surface).trim()]
      : [];

    return {
      surface: String(spec.surface || '').trim(),
      ipa: String(spec.ipa || '').trim(),
      template: String(spec.template || '').trim(), // e.g., C1aC2iC3 or root-and-pattern
      morphemes,
      fusionalFeatures: features, // e.g., ['1SG', 'ERG', 'PST', 'PFV']
      gloss: String(spec.gloss || features.join('.')).trim(),
      translation: String(spec.translation || '').trim(),
      stemName: String(spec.stemName || '').trim(), // links to flexMeta.stemNames
      allomorphEnv: String(spec.allomorphEnv || '').trim(), // phonEnv / morphEnv / synEnv
      lexemeId: String(spec.lexemeId || '').trim()
    };
  }

  function createConstraintMeta(meta = {}) {
    const domain = CONSTRAINT_DOMAINS.includes(meta.domain) ? meta.domain : 'grammar';
    const operator = CONSTRAINT_OPERATORS.includes(String(meta.operator || '').toUpperCase())
      ? String(meta.operator).toUpperCase()
      : 'REQUIRE';
    return {
      isConstraint: Boolean(meta.isConstraint),
      domain, // 'grammar' | 'phonotactics' | 'info-structure'
      operator, // 'REQUIRE' | 'FORBID' | 'BOOST' | 'SELECT' | 'MAP'
      name: String(meta.name || '').trim(),
      targetPos: meta.targetPos ? String(meta.targetPos).trim().toUpperCase() : null,
      targetSyntacticNode: meta.targetSyntacticNode ? String(meta.targetSyntacticNode).trim().toUpperCase() : null,
      targetRrgLayer: meta.targetRrgLayer ? String(meta.targetRrgLayer).trim().toUpperCase() : null,
      relativePos: meta.relativePos ? String(meta.relativePos).trim().toUpperCase() : null,
      requiredFeatures: Array.isArray(meta.requiredFeatures)
        ? meta.requiredFeatures.map((f) => String(f).trim().toUpperCase()).filter(Boolean)
        : [],
      forbiddenFeatures: Array.isArray(meta.forbiddenFeatures)
        ? meta.forbiddenFeatures.map((f) => String(f).trim().toUpperCase()).filter(Boolean)
        : [],
      requiredStemName: meta.requiredStemName ? String(meta.requiredStemName).trim() : null,
      phonotacticPattern: String(meta.phonotacticPattern || '').trim(),
      infoStructRole: String(meta.infoStructRole || '').trim().toUpperCase(), // TOPIC | FOCUS | BACKGROUND | CONTRAST
      weight: Number.isFinite(Number(meta.weight)) ? Number(meta.weight) : 2.0,
      enabled: meta.enabled !== false,
      repairHint: String(meta.repairHint || '').trim()
    };
  }

  function createNode(spec = {}) {
    return {
      id: String(spec.id || nextId('n')),
      label: String(spec.label || 'XP'),
      word: String(spec.word || ''),
      rule: String(spec.rule || ''),
      index: String(spec.index || ''), // binding / trace index (i, j, k)
      triangle: Boolean(spec.triangle),
      isCopy: Boolean(spec.isCopy), // MP strikethrough copy <DP>
      isTrace: Boolean(spec.isTrace), // MP trace t_i
      features: Array.isArray(spec.features) ? spec.features.map(String) : [], // MP [uPhi], [EPP], [+WH]
      // HPSG
      hpsgRole: String(spec.hpsgRole || ''),
      avm: spec.avm ? createAvm(spec.avm.type, spec.avm.rows, spec.avm.tag) : null,
      // RRG
      rrg: spec.rrg
        ? {
            layer: String(spec.rrg.layer || 'CORE').toUpperCase(),
            nodeType: String(spec.rrg.nodeType || 'RP').toUpperCase(),
            macrorole: String(spec.rrg.macrorole || 'NONE').toUpperCase(),
            projection: spec.rrg.projection === 'operator' ? 'operator' : 'constituent',
            operatorScope: String(spec.rrg.operatorScope || '')
          }
        : null,
      // CCG
      ccgCat: String(spec.ccgCat || ''),
      // Pregroup Grammar
      pregroupTypes: Array.isArray(spec.pregroupTypes)
        ? spec.pregroupTypes.map((pt) => createPregroupAtom(pt.base, pt.adjoints))
        : [],
      // Montague Grammar (<e,t> & lambda)
      montagueSpec: spec.montagueSpec ? createMontagueSpec(spec.montagueSpec) : null,
      // CxG
      cxgSpec: spec.cxgSpec
        ? {
            formPole: String(spec.cxgSpec.formPole || ''),
            meaningPole: String(spec.cxgSpec.meaningPole || ''),
            pragmaticsPole: String(spec.cxgSpec.pragmaticsPole || ''),
            inheritanceParent: String(spec.cxgSpec.inheritanceParent || ''),
            coIndex: String(spec.cxgSpec.coIndex || '')
          }
        : null,
      // Martin-Löf Type Theory (backward-compatible with VisualTreeStudio)
      typeTheory: spec.typeTheory
        ? {
            context: String(spec.typeTheory.context || 'Γ'),
            term: String(spec.typeTheory.term || ''),
            typeExpr: String(spec.typeTheory.typeExpr || '')
          }
        : null,
      // Fusional morphology tier (for terminal / lexical nodes)
      fusionalMorphology: spec.fusionalMorphology ? createFusionalMorphology(spec.fusionalMorphology) : null,
      // Optional manual canvas position
      pos: spec.pos && Number.isFinite(spec.pos.x) && Number.isFinite(spec.pos.y)
        ? { x: Number(spec.pos.x), y: Number(spec.pos.y) }
        : null
    };
  }

  function createEdge(spec = {}) {
    const type = EDGE_TYPES.includes(spec.type) ? spec.type : 'dominance';
    return {
      id: String(spec.id || nextId('e')),
      type,
      from: String(spec.from || ''),
      to: String(spec.to || ''),
      label: String(spec.label || ''),
      coIndex: String(spec.coIndex || ''), // shared tag [1], binding i, or lambda variable x
      fromAtomIdx: Number.isInteger(spec.fromAtomIdx) ? spec.fromAtomIdx : null, // Pregroup cup left atom index
      toAtomIdx: Number.isInteger(spec.toAtomIdx) ? spec.toAtomIdx : null, // Pregroup cup right atom index
      style: spec.style || (type === 'movement' ? 'curved-arrow' : type === 'agree' || type === 'operator-link' ? 'dashed' : 'solid')
    };
  }

  function createDocument(spec = {}) {
    const formalism = FORMALISMS.includes(spec.formalism) ? spec.formalism : 'hpsg';
    const now = new Date().toISOString();
    return {
      schemaVersion: SCHEMA_VERSION,
      id: String(spec.id || nextId('sdoc')),
      title: String(spec.title || `Untitled ${FORMALISM_META[formalism].label}`).trim(),
      formalism,
      scopeKey: String(spec.scopeKey || '').trim(),
      languageCode: String(spec.languageCode || '').trim().toLowerCase(),
      rootId: spec.rootId ? String(spec.rootId) : null,
      nodes: Array.isArray(spec.nodes) ? spec.nodes.map(createNode) : [],
      edges: Array.isArray(spec.edges) ? spec.edges.map(createEdge) : [],
      fusionalMorphology: Array.isArray(spec.fusionalMorphology)
        ? spec.fusionalMorphology.map(createFusionalMorphology)
        : [],
      constraintMeta: createConstraintMeta(spec.constraintMeta || {}),
      notes: String(spec.notes || ''),
      createdAt: spec.createdAt || now,
      updatedAt: spec.updatedAt || now
    };
  }

  // ==================== GRAPH HELPERS ====================

  function getNodeMap(doc) {
    const map = new Map();
    for (const n of doc?.nodes || []) map.set(n.id, n);
    return map;
  }

  function getChildren(doc, nodeId) {
    const map = getNodeMap(doc);
    return (doc?.edges || [])
      .filter((e) => e.type === 'dominance' && e.from === nodeId)
      .map((e) => map.get(e.to))
      .filter(Boolean);
  }

  function getParent(doc, nodeId) {
    const map = getNodeMap(doc);
    const edge = (doc?.edges || []).find((e) => e.type === 'dominance' && e.to === nodeId);
    return edge ? map.get(edge.from) || null : null;
  }

  function getNonDominanceEdges(doc) {
    return (doc?.edges || []).filter((e) => e.type !== 'dominance');
  }

  function getTerminalNodes(doc) {
    const parentIds = new Set(
      (doc?.edges || []).filter((e) => e.type === 'dominance').map((e) => e.from)
    );
    return (doc?.nodes || []).filter((n) => !parentIds.has(n.id));
  }

  // ==================== VALIDATION ====================

  function validateAvm(avm, path, errors) {
    if (!avm || typeof avm !== 'object') return;
    if (!Array.isArray(avm.rows)) {
      errors.push(`${path}: avm.rows must be an array.`);
      return;
    }
    avm.rows.forEach((r, idx) => {
      if (!r || typeof r !== 'object') {
        errors.push(`${path}.rows[${idx}]: invalid row object.`);
        return;
      }
      if (!r.attr) errors.push(`${path}.rows[${idx}]: missing attr.`);
      if (r.valType === 'avm' && r.subAvm) {
        validateAvm(r.subAvm, `${path}.rows[${idx}].subAvm`, errors);
      }
    });
  }

  function validateDocument(doc) {
    const errors = [];
    const warnings = [];

    if (!doc || typeof doc !== 'object') {
      return { valid: false, errors: ['Document must be a non-null object.'], warnings };
    }

    if (!doc.id || typeof doc.id !== 'string') errors.push('Missing or invalid document id.');
    if (!FORMALISMS.includes(doc.formalism)) {
      errors.push(`Unsupported formalism "${doc.formalism}". Expected one of: ${FORMALISMS.join(', ')}.`);
    }
    if (!Array.isArray(doc.nodes)) {
      errors.push('doc.nodes must be an array.');
    }
    if (!Array.isArray(doc.edges)) {
      errors.push('doc.edges must be an array.');
    }

    const nodeIds = new Set();
    for (let i = 0; i < (doc.nodes || []).length; i++) {
      const n = doc.nodes[i];
      if (!n?.id) {
        errors.push(`nodes[${i}]: missing id.`);
        continue;
      }
      if (nodeIds.has(n.id)) errors.push(`Duplicate node id "${n.id}".`);
      nodeIds.add(n.id);

      if (n.avm) validateAvm(n.avm, `nodes[${i}](${n.id}).avm`, errors);

      if (Array.isArray(n.pregroupTypes)) {
        n.pregroupTypes.forEach((pt, pi) => {
          if (!pt?.base) errors.push(`nodes[${i}].pregroupTypes[${pi}]: missing base type.`);
          if (pt?.adjoints && !Array.isArray(pt.adjoints)) {
            errors.push(`nodes[${i}].pregroupTypes[${pi}]: adjoints must be an array.`);
          } else if (Array.isArray(pt?.adjoints)) {
            for (const a of pt.adjoints) {
              if (a !== 'l' && a !== 'r') {
                errors.push(`nodes[${i}].pregroupTypes[${pi}]: invalid adjoint "${a}" (must be 'l' or 'r').`);
              }
            }
          }
        });
      }

      if (n.montagueSpec && typeof n.montagueSpec === 'object') {
        if (n.montagueSpec.compRule && !MONTAGUE_COMP_RULES.includes(n.montagueSpec.compRule)) {
          warnings.push(`nodes[${i}].montagueSpec.compRule "${n.montagueSpec.compRule}" is non-standard.`);
        }
      }
    }

    if (doc.rootId && !nodeIds.has(doc.rootId)) {
      errors.push(`rootId "${doc.rootId}" does not exist in doc.nodes.`);
    } else if (!doc.rootId && (doc.nodes || []).length > 0 && doc.formalism !== 'pregroup') {
      warnings.push('Document has nodes but no rootId set.');
    }

    const edgeIds = new Set();
    for (let i = 0; i < (doc.edges || []).length; i++) {
      const e = doc.edges[i];
      if (!e?.id) errors.push(`edges[${i}]: missing id.`);
      else if (edgeIds.has(e.id)) errors.push(`Duplicate edge id "${e.id}".`);
      else edgeIds.add(e.id);

      if (!EDGE_TYPES.includes(e?.type)) {
        errors.push(`edges[${i}]: invalid edge type "${e?.type}".`);
      }
      if (!nodeIds.has(e?.from)) errors.push(`edges[${i}]: source node "${e?.from}" not found.`);
      if (!nodeIds.has(e?.to)) errors.push(`edges[${i}]: target node "${e?.to}" not found.`);
    }

    if (doc.constraintMeta && typeof doc.constraintMeta === 'object') {
      if (doc.constraintMeta.domain && !CONSTRAINT_DOMAINS.includes(doc.constraintMeta.domain)) {
        errors.push(`constraintMeta.domain "${doc.constraintMeta.domain}" must be grammar | phonotactics | info-structure.`);
      }
      if (doc.constraintMeta.operator && !CONSTRAINT_OPERATORS.includes(doc.constraintMeta.operator)) {
        errors.push(`constraintMeta.operator "${doc.constraintMeta.operator}" is invalid.`);
      }
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  // ==================== MIGRATION FROM LEGACY VisualTreeStudio ====================

  function inferFormalismFromLegacyTree(legacyRoot) {
    if (!legacyRoot || typeof legacyRoot !== 'object') return 'hpsg';
    if (legacyRoot.isConstraintDiagram) return 'hpsg';
    const hasAvmRows = (legacyRoot.avm?.rows || []).length > 0;
    const hasCcgRule = /^[<>]|>B|<B|>T|<T|>S|<S/.test(String(legacyRoot.rule || ''));
    const hasMontagueRule = /^(FA|PM|PA|IFA|FC|QR)$/.test(String(legacyRoot.rule || ''));
    if (hasCcgRule) return 'ccg';
    if (hasMontagueRule || (legacyRoot.semType && !hasAvmRows)) return 'montague';
    if (hasAvmRows) return 'hpsg';
    return 'mp';
  }

  function migrateFromLegacyTree(legacyRoot, opts = {}) {
    if (!legacyRoot || typeof legacyRoot !== 'object') {
      return createDocument({ formalism: opts.formalism || 'hpsg', title: opts.title || 'Migrated Syntax Document' });
    }

    const formalism = FORMALISMS.includes(opts.formalism)
      ? opts.formalism
      : inferFormalismFromLegacyTree(legacyRoot);

    const nodes = [];
    const edges = [];
    const fusionalMorphology = [];

    function walk(legNode, parentId = null) {
      const id = String(legNode.id || nextId('n'));
      const isLeaf = !Array.isArray(legNode.children) || legNode.children.length === 0;
      const fusional =
        isLeaf && legNode.word
          ? createFusionalMorphology({
              surface: legNode.word,
              gloss: legNode.label || legNode.word
            })
          : null;

      if (fusional) fusionalMorphology.push(fusional);

      const node = createNode({
        id,
        label: legNode.label || 'XP',
        word: legNode.word || '',
        rule: legNode.rule || '',
        index: legNode.index || '',
        triangle: Boolean(legNode.triangle),
        hpsgRole: legNode.hpsgRole || '',
        avm: legNode.avm ? createAvm(legNode.avm.type, legNode.avm.rows, legNode.avm.tag) : null,
        ccgCat: legNode.ccgCat || '',
        montagueSpec:
          legNode.semType || formalism === 'montague'
            ? createMontagueSpec({
                semType: legNode.semType || '',
                lambdaExpr: legNode.typeTheory?.term || '',
                compRule: MONTAGUE_COMP_RULES.includes(legNode.rule) ? legNode.rule : ''
              })
            : null,
        typeTheory: legNode.typeTheory ? { ...legNode.typeTheory } : null,
        fusionalMorphology: fusional
      });

      nodes.push(node);

      if (parentId) {
        edges.push(
          createEdge({
            type: 'dominance',
            from: parentId,
            to: id,
            label: legNode.hpsgRole || ''
          })
        );
      }

      for (const ch of legNode.children || []) {
        walk(ch, id);
      }
    }

    walk(legacyRoot, null);

    return createDocument({
      id: opts.id || nextId('sdoc'),
      title: opts.title || legacyRoot.label || 'Migrated Syntax Tree',
      formalism,
      scopeKey: opts.scopeKey || '',
      languageCode: opts.languageCode || '',
      rootId: nodes[0]?.id || null,
      nodes,
      edges,
      fusionalMorphology,
      constraintMeta: createConstraintMeta({
        isConstraint: Boolean(legacyRoot.isConstraintDiagram),
        domain: 'grammar',
        name: legacyRoot.label || ''
      })
    });
  }

  // ==================== STARTER PRESETS FOR ALL 7 FORMALISMS ====================

  const PRESETS = {
    hpsg: () => {
      const root = createNode({
        id: 'hpsg-root',
        label: 'S (hd-filler-ph)',
        rule: 'Head-Filler Schema',
        hpsgRole: 'Mother',
        avm: createAvm('hd-filler-ph', [
          {
            attr: 'SYNSEM|LOC|CAT',
            valType: 'avm',
            subAvm: createAvm('cat', [
              { attr: 'HEAD', valType: 'atom', value: 'verb[fin]', tag: '1' },
              { attr: 'VAL|SUBJ', valType: 'list', value: '< >' },
              { attr: 'VAL|COMPS', valType: 'list', value: '< >' }
            ])
          },
          { attr: 'NONLOCAL|INHER|SLASH', valType: 'list', value: '{ }' },
          { attr: 'INFO-STR|FOCUS', valType: 'atom', value: '', tag: '2' }
        ])
      });

      const filler = createNode({
        id: 'hpsg-filler',
        label: 'NP [Filler / Focus]',
        word: 'Kim',
        hpsgRole: 'Filler-Dtr',
        avm: createAvm('synsem', [
          { attr: 'LOC', valType: 'atom', value: 'NP[acc]', tag: '2' },
          { attr: 'INFO-STR|FOCUS', valType: 'atom', value: '+' }
        ]),
        fusionalMorphology: createFusionalMorphology({
          surface: 'Kim',
          morphemes: ['Kim'],
          fusionalFeatures: ['3SG', 'ACC', 'FOC'],
          gloss: 'Kim.ACC.FOC',
          translation: 'Kim'
        })
      });

      const body = createNode({
        id: 'hpsg-body',
        label: 'S/NP (hd-subj-ph)',
        rule: 'Head-Subject Schema',
        hpsgRole: 'Head-Dtr',
        avm: createAvm('hd-subj-ph', [
          { attr: 'SYNSEM|LOC|CAT|HEAD', valType: 'atom', value: '', tag: '1' },
          { attr: 'NONLOCAL|INHER|SLASH', valType: 'list', value: '{ [2] }' }
        ])
      });

      const subj = createNode({
        id: 'hpsg-subj',
        label: 'NP [Subj]',
        word: 'Sandy',
        hpsgRole: 'Subj-Dtr',
        avm: createAvm('synsem', [{ attr: 'LOC|CAT|HEAD', valType: 'atom', value: 'noun[nom]' }])
      });

      const verb = createNode({
        id: 'hpsg-v',
        label: 'V/NP',
        word: 'saw',
        hpsgRole: 'Head-Dtr',
        avm: createAvm('word', [
          { attr: 'HEAD', valType: 'atom', value: 'verb[fin]', tag: '1' },
          { attr: 'NONLOCAL|INHER|SLASH', valType: 'list', value: '{ [2] }' }
        ]),
        fusionalMorphology: createFusionalMorphology({
          surface: 'saw',
          morphemes: ['saw'],
          fusionalFeatures: ['SEE', 'PST', 'PFV'],
          gloss: 'see.PST.PFV',
          translation: 'saw'
        })
      });

      return createDocument({
        title: 'HPSG Filler-Gap (SLASH) & Focus Constraint',
        formalism: 'hpsg',
        rootId: root.id,
        nodes: [root, filler, body, subj, verb],
        edges: [
          createEdge({ type: 'dominance', from: root.id, to: filler.id, label: 'Filler-Dtr' }),
          createEdge({ type: 'dominance', from: root.id, to: body.id, label: 'Head-Dtr' }),
          createEdge({ type: 'dominance', from: body.id, to: subj.id, label: 'Subj-Dtr' }),
          createEdge({ type: 'dominance', from: body.id, to: verb.id, label: 'Head-Dtr' }),
          createEdge({ type: 'slash-percolation', from: verb.id, to: filler.id, label: 'SLASH [2]', coIndex: '2' })
        ],
        fusionalMorphology: [filler.fusionalMorphology, verb.fusionalMorphology],
        constraintMeta: createConstraintMeta({
          isConstraint: true,
          domain: 'info-structure',
          operator: 'REQUIRE',
          name: 'Fronted Focus Filler-Gap Licensing',
          infoStructRole: 'FOCUS',
          repairHint: 'Ensure fronted focused NP binds a SLASH gap in the clause.'
        })
      });
    },

    rrg: () => {
      const clause = createNode({
        id: 'rrg-clause',
        label: 'CLAUSE',
        rrg: { layer: 'CLAUSE', nodeType: 'CLAUSE', macrorole: 'NONE', projection: 'constituent' }
      });
      const prcs = createNode({
        id: 'rrg-prcs',
        label: 'PrCS (Focus)',
        word: 'What',
        rrg: { layer: 'SLOT', nodeType: 'PrCS', macrorole: 'UNDERGOER', projection: 'constituent' }
      });
      const core = createNode({
        id: 'rrg-core',
        label: 'CORE',
        rrg: { layer: 'CORE', nodeType: 'CORE', macrorole: 'NONE', projection: 'constituent' }
      });
      const rp = createNode({
        id: 'rrg-rp1',
        label: 'RP (Actor)',
        word: 'Maya',
        rrg: { layer: 'CORE', nodeType: 'RP', macrorole: 'ACTOR', projection: 'constituent' }
      });
      const nuc = createNode({
        id: 'rrg-nuc',
        label: 'NUCLEUS',
        word: 'built',
        rrg: { layer: 'NUCLEUS', nodeType: 'NUC', macrorole: 'PRED', projection: 'constituent' },
        fusionalMorphology: createFusionalMorphology({
          surface: 'built',
          morphemes: ['built'],
          fusionalFeatures: ['BUILD', 'PST'],
          gloss: 'build.PST',
          translation: 'built'
        })
      });
      const opIf = createNode({
        id: 'rrg-op-if',
        label: 'IF: INT',
        rrg: { layer: 'CLAUSE', nodeType: 'OP', macrorole: 'NONE', projection: 'operator', operatorScope: 'CLAUSE' }
      });
      const opTns = createNode({
        id: 'rrg-op-tns',
        label: 'TNS: PST',
        rrg: { layer: 'CORE', nodeType: 'OP', macrorole: 'NONE', projection: 'operator', operatorScope: 'CLAUSE' }
      });

      return createDocument({
        title: 'RRG Dual-Projection Clause (PrCS + CORE + Operators)',
        formalism: 'rrg',
        rootId: clause.id,
        nodes: [clause, prcs, core, rp, nuc, opIf, opTns],
        edges: [
          createEdge({ type: 'dominance', from: clause.id, to: prcs.id }),
          createEdge({ type: 'dominance', from: clause.id, to: core.id }),
          createEdge({ type: 'dominance', from: core.id, to: rp.id }),
          createEdge({ type: 'dominance', from: core.id, to: nuc.id }),
          createEdge({ type: 'operator-link', from: opIf.id, to: clause.id, label: 'IF' }),
          createEdge({ type: 'operator-link', from: opTns.id, to: nuc.id, label: 'TNS' })
        ],
        fusionalMorphology: [nuc.fusionalMorphology]
      });
    },

    mp: () => {
      const cp = createNode({ id: 'mp-cp', label: 'CP', features: ['[+WH]', '[EPP]'] });
      const specCp = createNode({ id: 'mp-wh', label: 'DP', word: 'who', index: 'i', features: ['[iWH]'] });
      const cBar = createNode({ id: 'mp-cbar', label: "C'" });
      const cHead = createNode({ id: 'mp-c', label: 'C', word: 'did', features: ['[uT]', '[uWH]'] });
      const tp = createNode({ id: 'mp-tp', label: 'TP' });
      const subj = createNode({ id: 'mp-subj', label: 'DP', word: 'she', index: 'j', features: ['[3SG.F.NOM]'] });
      const vp = createNode({ id: 'mp-vp', label: 'VP' });
      const vHead = createNode({ id: 'mp-v', label: 'V', word: 'see' });
      const trace = createNode({ id: 'mp-trace', label: '<DP>', word: 't_i', index: 'i', isCopy: true, isTrace: true });

      return createDocument({
        title: 'Minimalist Program Wh-Movement & Agree',
        formalism: 'mp',
        rootId: cp.id,
        nodes: [cp, specCp, cBar, cHead, tp, subj, vp, vHead, trace],
        edges: [
          createEdge({ type: 'dominance', from: cp.id, to: specCp.id }),
          createEdge({ type: 'dominance', from: cp.id, to: cBar.id }),
          createEdge({ type: 'dominance', from: cBar.id, to: cHead.id }),
          createEdge({ type: 'dominance', from: cBar.id, to: tp.id }),
          createEdge({ type: 'dominance', from: tp.id, to: subj.id }),
          createEdge({ type: 'dominance', from: tp.id, to: vp.id }),
          createEdge({ type: 'dominance', from: vp.id, to: vHead.id }),
          createEdge({ type: 'dominance', from: vp.id, to: trace.id }),
          createEdge({ type: 'movement', from: trace.id, to: specCp.id, label: 'Wh-Move', coIndex: 'i' }),
          createEdge({ type: 'agree', from: cHead.id, to: trace.id, label: 'Agree [WH]' })
        ]
      });
    },

    ccg: () => {
      const root = createNode({ id: 'ccg-root', label: 'S/NP', ccgCat: 'S/NP', rule: '>B' });
      const tr = createNode({ id: 'ccg-tr', label: 'S/(S\\NP)', ccgCat: 'S/(S\\NP)', rule: '>T' });
      const np = createNode({ id: 'ccg-np', label: 'NP', ccgCat: 'NP', word: 'Alice' });
      const tv = createNode({ id: 'ccg-tv', label: '(S\\NP)/NP', ccgCat: '(S\\NP)/NP', word: 'admired' });

      return createDocument({
        title: 'CCG Type-Raising (>T) & Forward Composition (>B)',
        formalism: 'ccg',
        rootId: root.id,
        nodes: [root, tr, np, tv],
        edges: [
          createEdge({ type: 'dominance', from: root.id, to: tr.id }),
          createEdge({ type: 'dominance', from: tr.id, to: np.id }),
          createEdge({ type: 'dominance', from: root.id, to: tv.id })
        ]
      });
    },

    pregroup: () => {
      const w1 = createNode({
        id: 'pg-1',
        label: 'n',
        word: 'Dogs',
        pregroupTypes: [createPregroupAtom('n', [])]
      });
      const w2 = createNode({
        id: 'pg-2',
        label: 'n^r · s · n^l',
        word: 'chase',
        pregroupTypes: [
          createPregroupAtom('n', ['r']),
          createPregroupAtom('s', []),
          createPregroupAtom('n', ['l'])
        ]
      });
      const w3 = createNode({
        id: 'pg-3',
        label: 'n',
        word: 'cats',
        pregroupTypes: [createPregroupAtom('n', [])]
      });

      return createDocument({
        title: 'Pregroup Grammar Contraction (n · n^r · s · n^l · n → s)',
        formalism: 'pregroup',
        rootId: null,
        nodes: [w1, w2, w3],
        edges: [
          createEdge({
            type: 'pregroup-cup',
            from: w1.id,
            to: w2.id,
            fromAtomIdx: 0,
            toAtomIdx: 0,
            label: 'n·n^r→1'
          }),
          createEdge({
            type: 'pregroup-cup',
            from: w2.id,
            to: w3.id,
            fromAtomIdx: 2,
            toAtomIdx: 0,
            label: 'n^l·n→1'
          })
        ]
      });
    },

    montague: () => {
      const root = createNode({
        id: 'mg-root',
        label: 'TP',
        rule: 'FA',
        montagueSpec: createMontagueSpec({
          semType: 't',
          lambdaExpr: '∀x[student\'(x) → saw\'(x)(mary)]',
          compRule: 'FA'
        })
      });
      const qp = createNode({
        id: 'mg-qp',
        label: 'DP (QR)',
        word: 'every student',
        index: '1',
        montagueSpec: createMontagueSpec({
          semType: '<<e,t>,t>',
          lambdaExpr: 'λP. ∀x[student\'(x) → P(x)]',
          compRule: 'QR'
        })
      });
      const pa = createNode({
        id: 'mg-pa',
        label: 'λ1',
        rule: 'PA',
        index: '1',
        montagueSpec: createMontagueSpec({
          semType: '<e,t>',
          lambdaExpr: 'λx_1. saw\'(x_1)(mary)',
          compRule: 'PA'
        })
      });
      const sInner = createNode({
        id: 'mg-s',
        label: 'TP',
        rule: 'FA',
        montagueSpec: createMontagueSpec({
          semType: 't',
          lambdaExpr: 'saw\'(x_1)(mary)',
          compRule: 'FA'
        })
      });
      const subj = createNode({
        id: 'mg-subj',
        label: 'DP',
        word: 'Mary',
        montagueSpec: createMontagueSpec({ semType: 'e', lambdaExpr: 'mary', compRule: 'Lex' })
      });
      const vp = createNode({
        id: 'mg-vp',
        label: 'VP',
        rule: 'FA',
        montagueSpec: createMontagueSpec({ semType: '<e,t>', lambdaExpr: 'λy. saw\'(x_1)(y)', compRule: 'FA' })
      });
      const v = createNode({
        id: 'mg-v',
        label: 'V',
        word: 'saw',
        montagueSpec: createMontagueSpec({ semType: '<e,<e,t>>', lambdaExpr: 'λx. λy. saw\'(x)(y)', compRule: 'Lex' })
      });
      const trace = createNode({
        id: 'mg-t',
        label: 't_1',
        word: 't_1',
        index: '1',
        isTrace: true,
        montagueSpec: createMontagueSpec({ semType: 'e', lambdaExpr: 'x_1', compRule: 'Lex' })
      });

      return createDocument({
        title: 'Montague Grammar (<e,t>) Quantifier Raising & PA',
        formalism: 'montague',
        rootId: root.id,
        nodes: [root, qp, pa, sInner, subj, vp, v, trace],
        edges: [
          createEdge({ type: 'dominance', from: root.id, to: qp.id }),
          createEdge({ type: 'dominance', from: root.id, to: pa.id }),
          createEdge({ type: 'dominance', from: pa.id, to: sInner.id }),
          createEdge({ type: 'dominance', from: sInner.id, to: subj.id }),
          createEdge({ type: 'dominance', from: sInner.id, to: vp.id }),
          createEdge({ type: 'dominance', from: vp.id, to: v.id }),
          createEdge({ type: 'dominance', from: vp.id, to: trace.id }),
          createEdge({ type: 'movement', from: trace.id, to: qp.id, label: 'QR', coIndex: '1' }),
          createEdge({ type: 'lambda-bind', from: pa.id, to: trace.id, label: 'λx_1', coIndex: '1' })
        ]
      });
    },

    cxg: () => {
      const cxn = createNode({
        id: 'cxg-root',
        label: 'Ditransitive Construction',
        cxgSpec: {
          formPole: '[Subj_i  V  Obj1_j  Obj2_k]',
          meaningPole: 'CAUSE-RECEIVE(Agent_i, Recipient_j, Theme_k)',
          pragmaticsPole: 'Recipient_j = Given / Secondary Topic',
          inheritanceParent: 'Argument-Structure-Cxn',
          coIndex: 'ditrans'
        }
      });
      const s1 = createNode({
        id: 'cxg-s1',
        label: 'Subj_i',
        word: 'She',
        cxgSpec: { formPole: 'NP[nom]', meaningPole: 'Agent_i', pragmaticsPole: 'Topic', coIndex: 'i' }
      });
      const s2 = createNode({
        id: 'cxg-s2',
        label: 'V',
        word: 'baked',
        cxgSpec: { formPole: 'V[fin]', meaningPole: 'Means-Action', pragmaticsPole: '', coIndex: 'pred' }
      });
      const s3 = createNode({
        id: 'cxg-s3',
        label: 'Obj1_j',
        word: 'him',
        cxgSpec: { formPole: 'NP[dat/acc]', meaningPole: 'Recipient_j', pragmaticsPole: 'Given', coIndex: 'j' }
      });
      const s4 = createNode({
        id: 'cxg-s4',
        label: 'Obj2_k',
        word: 'a cake',
        cxgSpec: { formPole: 'NP[acc]', meaningPole: 'Theme_k', pragmaticsPole: 'Focus', coIndex: 'k' }
      });

      return createDocument({
        title: 'CxG Ditransitive Form-Meaning Pairing',
        formalism: 'cxg',
        rootId: cxn.id,
        nodes: [cxn, s1, s2, s3, s4],
        edges: [
          createEdge({ type: 'dominance', from: cxn.id, to: s1.id }),
          createEdge({ type: 'dominance', from: cxn.id, to: s2.id }),
          createEdge({ type: 'dominance', from: cxn.id, to: s3.id }),
          createEdge({ type: 'dominance', from: cxn.id, to: s4.id })
        ]
      });
    }
  };

  function getPreset(formalism = 'hpsg') {
    const key = FORMALISMS.includes(formalism) ? formalism : 'hpsg';
    return PRESETS[key]();
  }

  return {
    SCHEMA_VERSION,
    FORMALISMS,
    FORMALISM_META,
    EDGE_TYPES,
    CONSTRAINT_DOMAINS,
    CONSTRAINT_OPERATORS,
    MONTAGUE_COMP_RULES,
    nextId,
    deepClone,
    createAvm,
    createPregroupAtom,
    createMontagueSpec,
    createFusionalMorphology,
    createConstraintMeta,
    createNode,
    createEdge,
    createDocument,
    getNodeMap,
    getChildren,
    getParent,
    getNonDominanceEdges,
    getTerminalNodes,
    validateDocument,
    migrateFromLegacyTree,
    PRESETS,
    getPreset
  };
})();