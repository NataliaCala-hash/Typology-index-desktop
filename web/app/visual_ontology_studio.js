// web/app/visual_ontology_studio.js
// Interactive WYSIWYG Visual Ontology Model Creator (.ttl) AND Bidirectional Visual SPARQL Query Builder (.rq)
window.VisualOntologyStudio = (() => {
  let uidCounter = 1;
  const nextId = () => `ont-node-${Date.now()}-${uidCounter++}`;
  const nextEdgeId = () => `ont-edge-${Date.now()}-${uidCounter++}`;

  const UPPER_ANCHORS = [
    'owl:Class',
    'bfo:BFO_0000001 (entity)',
    'bfo:BFO_0000002 (continuant)',
    'bfo:BFO_0000040 (material entity)',
    'bfo:BFO_0000020 (specifically dependent continuant)',
    'bfo:BFO_0000019 (quality)',
    'bfo:BFO_0000023 (role)',
    'bfo:BFO_0000031 (generically dependent continuant)',
    'bfo:BFO_0000015 (process)',
    'cco:InformationContentEntity',
    'cco:DescriptiveInformationContentEntity',
    'cco:DesignativeInformationContentEntity',
    'cco:ActOfCommunication',
    'dul:Entity',
    'dul:InformationObject',
    'dul:InformationRealization',
    'dul:Description',
    'dul:Situation',
    'dul:Concept',
    'dul:Role',
    'skos:Concept'
  ];

  const COMMON_PROPERTIES = [
    'rdfs:subClassOf',
    'rdf:type',
    'owl:equivalentClass',
    'owl:disjointWith',
    'bfo:BFO_0000176 (continuant part of)',
    'bfo:BFO_0000197 (inheres in)',
    'bfo:BFO_0000056 (participates in)',
    'bfo:BFO_0000055 (realizes)',
    'bfo:BFO_0000084 (generically depends on)',
    'bfo:BFO_0000059 (concretizes)',
    'cco:is_about',
    'cco:described_by',
    'cco:designated_by',
    'cco:uses_language',
    'cco:has_agent',
    'dul:expresses',
    'dul:realizes',
    'dul:satisfies',
    'dul:classifies',
    'dul:definesRole',
    'skos:broader',
    'skos:exactMatch'
  ];

  const ONTOLOGY_PRESETS = {
    'BFO + CCO Linguistic Sign & Utterance Model': () => ({
      prefixes: {
        '': 'http://typologyindex.org/ont#',
        rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
        rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
        owl: 'http://www.w3.org/2002/07/owl#',
        xsd: 'http://www.w3.org/2001/XMLSchema#',
        bfo: 'http://purl.obolibrary.org/obo/',
        cco: 'http://www.ontologyrepository.com/CommonCoreOntologies/',
        dul: 'http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#'
      },
      nodes: [
        {
          id: 'n-ice',
          kind: 'class',
          iri: 'cco:InformationContentEntity',
          label: 'Information Content Entity (CCO)',
          upperFramework: 'CCO / BFO',
          x: 430,
          y: 70,
          dataProps: [],
          restrictions: []
        },
        {
          id: 'n-morpheme',
          kind: 'class',
          iri: ':GrammaticalMorpheme',
          label: 'Grammatical Morpheme',
          upperFramework: 'Custom Class',
          x: 225,
          y: 235,
          dataProps: [{ prop: 'rdfs:comment', value: 'Bound or free functional formative', datatype: 'xsd:string' }],
          restrictions: [{ prop: ':expressesCategory', quantifier: 'some', filler: ':GrammaticalCategory' }]
        },
        {
          id: 'n-cat',
          kind: 'class',
          iri: ':GrammaticalCategory',
          label: 'Grammatical Category',
          upperFramework: 'Custom Class',
          x: 645,
          y: 235,
          dataProps: [],
          restrictions: []
        },
        {
          id: 'n-inst-obv',
          kind: 'instance',
          iri: ':morpheme_obv_marker',
          label: 'Obviative Suffix (-obv)',
          upperFramework: 'Named Individual',
          x: 225,
          y: 425,
          dataProps: [
            { prop: 'cco:has_text_value', value: '-ah', datatype: 'xsd:string' },
            { prop: ':hasSlotPosition', value: '4', datatype: 'xsd:integer' }
          ],
          restrictions: []
        },
        {
          id: 'n-inst-cat',
          kind: 'instance',
          iri: ':ObviativeFourthPerson',
          label: 'Obviative (4th Person)',
          upperFramework: 'Named Individual',
          x: 645,
          y: 425,
          dataProps: [{ prop: ':leipzigGloss', value: 'OBV', datatype: 'xsd:string' }],
          restrictions: []
        },
        {
          id: 'n-val-gloss',
          kind: 'value',
          iri: '"OBV"^^xsd:string',
          label: '"OBV" (Leipzig Gloss)',
          upperFramework: 'xsd:string',
          x: 645,
          y: 585,
          dataProps: [],
          restrictions: []
        }
      ],
      edges: [
        { id: 'e-1', source: 'n-morpheme', target: 'n-ice', prop: 'rdfs:subClassOf', propChar: '', patternMode: 'REQUIRED' },
        { id: 'e-2', source: 'n-cat', target: 'n-ice', prop: 'rdfs:subClassOf', propChar: '', patternMode: 'REQUIRED' },
        { id: 'e-3', source: 'n-inst-obv', target: 'n-morpheme', prop: 'rdf:type', propChar: '', patternMode: 'REQUIRED' },
        { id: 'e-4', source: 'n-inst-cat', target: 'n-cat', prop: 'rdf:type', propChar: '', patternMode: 'REQUIRED' },
        { id: 'e-5', source: 'n-inst-obv', target: 'n-inst-cat', prop: 'cco:is_about', propChar: '', patternMode: 'REQUIRED' },
        { id: 'e-6', source: 'n-inst-cat', target: 'n-val-gloss', prop: ':leipzigGloss', propChar: 'DatatypeProperty', patternMode: 'REQUIRED' }
      ],
      sparqlMeta: {
        queryForm: 'SELECT',
        distinct: true,
        projectedVars: '?marker ?label ?category',
        orderBy: '?marker',
        limit: '100',
        filters: []
      }
    }),

    'DOLCE (DUL) Descriptions & Situations (DnS) Clause Frame': () => ({
      prefixes: {
        '': 'http://typologyindex.org/ont#',
        rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
        rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
        owl: 'http://www.w3.org/2002/07/owl#',
        xsd: 'http://www.w3.org/2001/XMLSchema#',
        dul: 'http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#'
      },
      nodes: [
        { id: 'd-desc', kind: 'class', iri: 'dul:Description', label: 'DUL Description', upperFramework: 'DUL', x: 220, y: 80, dataProps: [], restrictions: [] },
        { id: 'd-sit', kind: 'class', iri: 'dul:Situation', label: 'DUL Situation', upperFramework: 'DUL', x: 610, y: 80, dataProps: [], restrictions: [] },
        { id: 'd-role', kind: 'class', iri: 'dul:Role', label: 'DUL Thematic Role', upperFramework: 'DUL', x: 220, y: 245, dataProps: [], restrictions: [] },
        { id: 'd-frame', kind: 'instance', iri: ':DirectInverseFrame', label: 'Direct-Inverse Clause Frame', upperFramework: 'Instance', x: 220, y: 415, dataProps: [], restrictions: [] },
        { id: 'd-sit-ex', kind: 'instance', iri: ':UtteranceSituation_01', label: 'Utterance Situation #01', upperFramework: 'Instance', x: 610, y: 415, dataProps: [], restrictions: [] }
      ],
      edges: [
        { id: 'de-1', source: 'd-desc', target: 'd-role', prop: 'dul:definesRole', propChar: '', patternMode: 'REQUIRED' },
        { id: 'de-2', source: 'd-sit', target: 'd-desc', prop: 'dul:satisfies', propChar: '', patternMode: 'REQUIRED' },
        { id: 'de-3', source: 'd-frame', target: 'd-desc', prop: 'rdf:type', propChar: '', patternMode: 'REQUIRED' },
        { id: 'de-4', source: 'd-sit-ex', target: 'd-sit', prop: 'rdf:type', propChar: '', patternMode: 'REQUIRED' },
        { id: 'de-5', source: 'd-sit-ex', target: 'd-frame', prop: 'dul:satisfies', propChar: '', patternMode: 'REQUIRED' }
      ],
      sparqlMeta: { queryForm: 'SELECT', distinct: true, projectedVars: '*', orderBy: '', limit: '100', filters: [] }
    })
  };

  const SPARQL_PRESETS = {
    'Query All InformationObjects & Labels (DUL / BFO)': () => ({
      prefixes: {
        '': 'http://typologyindex.org/ont#',
        rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
        rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
        dul: 'http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#',
        cco: 'http://www.ontologyrepository.com/CommonCoreOntologies/'
      },
      nodes: [
        { id: 'q-item', kind: 'variable', iri: '?item', label: 'Variable ?item', upperFramework: 'Projected Var', x: 220, y: 120, dataProps: [], restrictions: [] },
        { id: 'q-cls', kind: 'class', iri: 'dul:InformationObject', label: 'DUL InformationObject', upperFramework: 'DUL', x: 610, y: 120, dataProps: [], restrictions: [] },
        { id: 'q-lbl', kind: 'variable', iri: '?label', label: 'Variable ?label', upperFramework: 'Projected Var', x: 220, y: 310, dataProps: [], restrictions: [] },
        { id: 'q-expr', kind: 'variable', iri: '?concept', label: 'Variable ?concept', upperFramework: 'Optional Var', x: 610, y: 310, dataProps: [], restrictions: [] }
      ],
      edges: [
        { id: 'qe-1', source: 'q-item', target: 'q-cls', prop: 'rdf:type', propChar: '', patternMode: 'REQUIRED' },
        { id: 'qe-2', source: 'q-item', target: 'q-lbl', prop: 'rdfs:label', propChar: '', patternMode: 'OPTIONAL' },
        { id: 'qe-3', source: 'q-item', target: 'q-expr', prop: 'dul:expresses', propChar: '', patternMode: 'OPTIONAL' }
      ],
      sparqlMeta: {
        queryForm: 'SELECT',
        distinct: true,
        projectedVars: '?item ?label ?concept',
        orderBy: '?item',
        limit: '100',
        filters: []
      }
    }),

    'Query Subclass Taxonomy Hierarchy (rdfs:subClassOf)': () => ({
      prefixes: {
        '': 'http://typologyindex.org/ont#',
        rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
        rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
        owl: 'http://www.w3.org/2002/07/owl#'
      },
      nodes: [
        { id: 'qs-sub', kind: 'variable', iri: '?subclass', label: 'Variable ?subclass', upperFramework: 'Projected Var', x: 220, y: 140, dataProps: [], restrictions: [] },
        { id: 'qs-sup', kind: 'variable', iri: '?superclass', label: 'Variable ?superclass', upperFramework: 'Projected Var', x: 610, y: 140, dataProps: [], restrictions: [] },
        { id: 'qs-lbl', kind: 'variable', iri: '?label', label: 'Variable ?label', upperFramework: 'Projected Var', x: 220, y: 320, dataProps: [], restrictions: [] }
      ],
      edges: [
        { id: 'qse-1', source: 'qs-sub', target: 'qs-sup', prop: 'rdfs:subClassOf', propChar: '', patternMode: 'REQUIRED' },
        { id: 'qse-2', source: 'qs-sub', target: 'qs-lbl', prop: 'rdfs:label', propChar: '', patternMode: 'OPTIONAL' }
      ],
      sparqlMeta: {
        queryForm: 'SELECT',
        distinct: true,
        projectedVars: '?subclass ?superclass ?label',
        orderBy: '?superclass ?subclass',
        limit: '200',
        filters: []
      }
    })
  };

  // ==================== 1. TURTLE (.TTL) COMPILER ====================
  function compileModelToTurtle(model) {
    const lines = [];
    for (const [pfx, uri] of Object.entries(model.prefixes || {})) {
      lines.push(`@prefix ${pfx}: <${uri}> .`);
    }
    lines.push('');

    const declaredProps = new Set();
    for (const e of model.edges || []) {
      const cleanProp = e.prop.split(' ')[0].trim();
      if (
        cleanProp.startsWith(':') &&
        !declaredProps.has(cleanProp) &&
        !['rdf:type', 'rdfs:subClassOf', 'owl:equivalentClass', 'owl:disjointWith'].includes(cleanProp)
      ) {
        declaredProps.add(cleanProp);
        const pType = e.propChar === 'DatatypeProperty' ? 'owl:DatatypeProperty' : 'owl:ObjectProperty';
        const extraType = e.propChar && e.propChar !== 'DatatypeProperty' ? ` , owl:${e.propChar}` : '';
        lines.push(`${cleanProp} a ${pType}${extraType} .`);
      }
    }
    if (declaredProps.size) lines.push('');

    for (const n of model.nodes || []) {
      if (n.kind === 'value' || n.kind === 'variable') continue;
      const subj = n.iri.trim() || `:Node_${n.id}`;
      const stmtParts = [];

      if (n.kind === 'class') {
        stmtParts.push('a owl:Class');
      } else if (n.kind === 'instance') {
        const typeEdges = (model.edges || []).filter((e) => e.source === n.id && e.prop.startsWith('rdf:type'));
        if (!typeEdges.length) stmtParts.push('a owl:NamedIndividual');
      }

      if (n.label) {
        stmtParts.push(`rdfs:label "${n.label.replace(/"/g, '\\"')}"`);
      }

      for (const dp of n.dataProps || []) {
        if (!dp.prop || dp.value === undefined || dp.value === '') continue;
        const p = dp.prop.split(' ')[0].trim();
        const dt = dp.datatype || 'xsd:string';
        const lit =
          dt === 'xsd:integer' || dt === 'xsd:decimal'
            ? `"${dp.value}"^^${dt}`
            : `"${String(dp.value).replace(/"/g, '\\"')}"`;
        stmtParts.push(`${p} ${lit}`);
      }

      for (const rest of n.restrictions || []) {
        if (!rest.prop || !rest.filler) continue;
        const qPred =
          rest.quantifier === 'only'
            ? 'owl:allValuesFrom'
            : rest.quantifier === 'exact1'
            ? 'owl:qualifiedCardinality "1"^^xsd:nonNegativeInteger ; owl:onClass'
            : 'owl:someValuesFrom';
        stmtParts.push(
          `rdfs:subClassOf [ a owl:Restriction ; owl:onProperty ${rest.prop.trim()} ; ${qPred} ${rest.filler.trim()} ]`
        );
      }

      const outEdges = (model.edges || []).filter((e) => e.source === n.id);
      for (const e of outEdges) {
        const targetNode = (model.nodes || []).find((x) => x.id === e.target);
        if (!targetNode || targetNode.kind === 'variable') continue;
        const pred = e.prop.split(' ')[0].trim();
        const obj =
          targetNode.kind === 'value'
            ? targetNode.iri.startsWith('"')
              ? targetNode.iri
              : `"${targetNode.iri.replace(/"/g, '\\"')}"`
            : targetNode.iri.trim();
        stmtParts.push(`${pred} ${obj}`);
      }

      if (stmtParts.length) {
        lines.push(`${subj} ${stmtParts.join(' ;\n    ')} .`);
        lines.push('');
      }
    }

    return lines.join('\n').trim();
  }

  // ==================== 2. BIDIRECTIONAL SPARQL COMPILER & PARSER ====================
  function formatTermForSparql(node) {
    if (!node) return '?x';
    const raw = (node.iri || '').trim();
    if (node.kind === 'variable') return raw.startsWith('?') || raw.startsWith('$') ? raw : `?${raw.replace(/[^a-zA-Z0-9_]/g, '') || 'var'}`;
    if (node.kind === 'value') {
      if (raw.startsWith('"') || /^[0-9]+(\.[0-9]+)?$/.test(raw)) return raw;
      return `"${raw.replace(/"/g, '\\"')}"`;
    }
    return raw || '?node';
  }

  function compileModelToSparql(model) {
    const meta = model.sparqlMeta || {
      queryForm: 'SELECT',
      distinct: true,
      projectedVars: '*',
      orderBy: '',
      limit: '100',
      filters: []
    };

    const lines = [];
    for (const [pfx, uri] of Object.entries(model.prefixes || {})) {
      lines.push(`PREFIX ${pfx}: <${uri}>`);
    }
    lines.push('');

    const requiredTriples = [];
    const optionalTriples = [];
    const minusTriples = [];
    const discoveredVars = new Set();

    for (const n of model.nodes || []) {
      if (n.kind === 'variable') {
        discoveredVars.add(formatTermForSparql(n));
      }
      for (const dp of n.dataProps || []) {
        if (!dp.prop || dp.value === undefined || dp.value === '') continue;
        const sTerm = formatTermForSparql(n);
        const pTerm = dp.prop.split(' ')[0].trim();
        const oTerm =
          String(dp.value).startsWith('?')
            ? String(dp.value).trim()
            : `"${String(dp.value).replace(/"/g, '\\"')}"`;
        if (oTerm.startsWith('?')) discoveredVars.add(oTerm);
        requiredTriples.push(`  ${sTerm} ${pTerm} ${oTerm} .`);
      }
    }

    for (const e of model.edges || []) {
      const sNode = (model.nodes || []).find((n) => n.id === e.source);
      const tNode = (model.nodes || []).find((n) => n.id === e.target);
      if (!sNode || !tNode) continue;
      const sTerm = formatTermForSparql(sNode);
      const tTerm = formatTermForSparql(tNode);
      const pTerm = e.prop.split(' ')[0].trim();
      if (sTerm.startsWith('?')) discoveredVars.add(sTerm);
      if (pTerm.startsWith('?')) discoveredVars.add(pTerm);
      if (tTerm.startsWith('?')) discoveredVars.add(tTerm);

      const stmt = `${sTerm} ${pTerm} ${tTerm} .`;
      if (e.patternMode === 'OPTIONAL') optionalTriples.push(`  OPTIONAL { ${stmt} }`);
      else if (e.patternMode === 'MINUS') minusTriples.push(`  MINUS { ${stmt} }`);
      else requiredTriples.push(`  ${stmt}`);
    }

    const qForm = (meta.queryForm || 'SELECT').toUpperCase();
    const varsList =
      (meta.projectedVars || '').trim() ||
      (discoveredVars.size ? [...discoveredVars].join(' ') : '*');

    if (qForm === 'ASK') {
      lines.push('ASK WHERE {');
    } else if (qForm === 'CONSTRUCT') {
      lines.push('CONSTRUCT {');
      for (const rt of requiredTriples) lines.push(`  ${rt.trim()}`);
      lines.push('} WHERE {');
    } else if (qForm === 'DESCRIBE') {
      lines.push(`DESCRIBE ${varsList} WHERE {`);
    } else {
      lines.push(`SELECT ${meta.distinct ? 'DISTINCT ' : ''}${varsList} WHERE {`);
    }

    if (!requiredTriples.length && !optionalTriples.length && !minusTriples.length) {
      lines.push('  ?s ?p ?o .');
    } else {
      lines.push(...requiredTriples);
      lines.push(...optionalTriples);
      lines.push(...minusTriples);
    }

    for (const flt of meta.filters || []) {
      if (flt && flt.trim()) {
        lines.push(`  FILTER (${flt.trim()})`);
      }
    }

    lines.push('}');

    if (qForm === 'SELECT') {
      if (meta.orderBy && meta.orderBy.trim()) {
        lines.push(`ORDER BY ${meta.orderBy.trim()}`);
      }
      if (meta.limit && String(meta.limit).trim()) {
        lines.push(`LIMIT ${String(meta.limit).trim()}`);
      }
    }

    return lines.join('\n').trim();
  }

  function parseSparqlToModel(sparqlText, existingModel = null) {
    const prefixes = {
      '': 'http://typologyindex.org/ont#',
      rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
      rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
      owl: 'http://www.w3.org/2002/07/owl#',
      xsd: 'http://www.w3.org/2001/XMLSchema#',
      bfo: 'http://purl.obolibrary.org/obo/',
      cco: 'http://www.ontologyrepository.com/CommonCoreOntologies/',
      dul: 'http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#',
      dlp: 'http://www.loa-cnr.it/ontologies/DOLCE-Lite.owl#'
    };

    for (const m of sparqlText.matchAll(/PREFIX\s+([a-zA-Z0-9_-]*):\s*<([^>]+)>/gi)) {
      prefixes[m[1]] = m[2];
    }

    let queryForm = 'SELECT';
    let distinct = false;
    let projectedVars = '*';

    const selMatch = sparqlText.match(/\bSELECT\s+(DISTINCT\s+)?([\s\S]*?)\bWHERE\b/i);
    if (selMatch) {
      queryForm = 'SELECT';
      distinct = Boolean(selMatch[1]);
      projectedVars = (selMatch[2] || '*').trim().replace(/\s+/g, ' ');
    } else if (/\bASK\b/i.test(sparqlText)) {
      queryForm = 'ASK';
    } else if (/\bCONSTRUCT\b/i.test(sparqlText)) {
      queryForm = 'CONSTRUCT';
    } else if (/\bDESCRIBE\b/i.test(sparqlText)) {
      queryForm = 'DESCRIBE';
    }

    const orderMatch = sparqlText.match(/\bORDER\s+BY\s+([^\n}]+)/i);
    const limitMatch = sparqlText.match(/\bLIMIT\s+(\d+)/i);

    let whereBody = '';
    const whereIdx = sparqlText.search(/\bWHERE\s*\{/i);
    if (whereIdx >= 0) {
      const openBrace = sparqlText.indexOf('{', whereIdx);
      let depth = 0;
      for (let i = openBrace; i < sparqlText.length; i++) {
        if (sparqlText[i] === '{') depth++;
        else if (sparqlText[i] === '}') {
          depth--;
          if (depth === 0) {
            whereBody = sparqlText.slice(openBrace + 1, i);
            break;
          }
        }
      }
    }

    const filters = [];
    whereBody = whereBody.replace(/\bFILTER\s*\(([^()]+|\([^()]*\))*\)/gi, (full) => {
      const inner = full.replace(/^FILTER\s*\(/i, '').replace(/\)$/, '').trim();
      if (inner) filters.push(inner);
      return '';
    });

    const parsedTriples = [];

    whereBody = whereBody.replace(/\b(OPTIONAL|MINUS)\s*\{([^{}]*)\}/gi, (_m, kw, inner) => {
      const mode = kw.toUpperCase();
      for (const stmt of inner.split(/\.\s*(?:\n|$)/)) {
        const toks = stmt.trim().match(/(?:"[^"]*"(?:\^\^[^\s]+|@[a-z-]+)?|<[^>]+>|[^\s;]+)/g);
        if (toks && toks.length >= 3) {
          parsedTriples.push({ s: toks[0], p: toks[1], o: toks.slice(2).join(' '), patternMode: mode });
        }
      }
      return '';
    });

    for (const stmt of whereBody.split(/\.\s*(?:\n|$)/)) {
      const trimmed = stmt.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const segs = trimmed.split(/\s*;\s*/);
      const firstToks = segs[0].trim().match(/(?:"[^"]*"(?:\^\^[^\s]+|@[a-z-]+)?|<[^>]+>|[^\s]+)/g);
      if (!firstToks || firstToks.length < 3) continue;
      const subj = firstToks[0];
      parsedTriples.push({ s: subj, p: firstToks[1], o: firstToks.slice(2).join(' '), patternMode: 'REQUIRED' });
      for (let i = 1; i < segs.length; i++) {
        const subToks = segs[i].trim().match(/(?:"[^"]*"(?:\^\^[^\s]+|@[a-z-]+)?|<[^>]+>|[^\s]+)/g);
        if (subToks && subToks.length >= 2) {
          parsedTriples.push({ s: subj, p: subToks[0], o: subToks.slice(1).join(' '), patternMode: 'REQUIRED' });
        }
      }
    }

    const prevPos = new Map((existingModel?.nodes || []).map((n) => [n.iri.trim(), { x: n.x, y: n.y }]));
    const nodeMap = new Map();

    const classifyTerm = (term, isObject = false) => {
      if (term.startsWith('?') || term.startsWith('$')) {
        return { kind: 'variable', label: `Variable ${term}`, upperFramework: 'SPARQL Variable' };
      }
      if (term.startsWith('"') || /^[0-9]+(\.[0-9]+)?$/.test(term)) {
        return { kind: 'value', label: term, upperFramework: 'Literal Value' };
      }
      if (isObject || /^[a-zA-Z0-9_-]*:[A-Z]/.test(term)) {
        return { kind: 'class', label: term.split(':').pop() || term, upperFramework: 'Ontology Class' };
      }
      return { kind: 'instance', label: term.split(':').pop() || term, upperFramework: 'Named Individual' };
    };

    const getOrCreateNode = (term, isObject = false) => {
      const key = term.trim();
      if (nodeMap.has(key)) return nodeMap.get(key);
      const idx = nodeMap.size;
      const meta = classifyTerm(key, isObject);
      const old = prevPos.get(key);
      const node = {
        id: nextId(),
        kind: meta.kind,
        iri: key,
        label: meta.label,
        upperFramework: meta.upperFramework,
        x: old ? old.x : 190 + (idx % 3) * 255,
        y: old ? old.y : 100 + Math.floor(idx / 3) * 165,
        dataProps: [],
        restrictions: []
      };
      nodeMap.set(key, node);
      return node;
    };

    const edges = [];
    for (const tr of parsedTriples) {
      const sNode = getOrCreateNode(tr.s, false);
      const tNode = getOrCreateNode(tr.o, tr.p === 'rdf:type' || tr.p === 'a' || tr.p === 'rdfs:subClassOf');
      edges.push({
        id: nextEdgeId(),
        source: sNode.id,
        target: tNode.id,
        prop: tr.p === 'a' ? 'rdf:type' : tr.p,
        propChar: '',
        patternMode: tr.patternMode
      });
    }

    return {
      prefixes,
      nodes: [...nodeMap.values()],
      edges,
      sparqlMeta: {
        queryForm,
        distinct,
        projectedVars,
        orderBy: orderMatch ? orderMatch[1].trim() : '',
        limit: limitMatch ? limitMatch[1].trim() : '',
        filters
      }
    };
  }

  // ==================== 3. CONTENT-ADAPTIVE SVG RENDERER ====================
  function escapeXml(s) {
    return String(s || '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>');
  }

  function formatDetailRows(n) {
    const rows = [];
    for (const dp of n.dataProps || []) {
      const pName = (dp.prop || '').split(' ')[0];
      rows.push({ kind: 'dp', text: `${pName} = "${dp.value ?? ''}"` });
    }
    for (const r of n.restrictions || []) {
      const qSym = r.quantifier === 'only' ? '∀' : r.quantifier === 'exact1' ? '=1' : '∃';
      rows.push({ kind: 'rest', text: `⊑ ${qSym} ${(r.prop || '').trim()} . ${(r.filler || '').trim()}` });
    }
    return rows;
  }

  function measureOntologyNode(n) {
    const tag =
      n.kind === 'variable'
        ? `SPARQL VARIABLE (${n.upperFramework || '?var'})`
        : n.kind === 'instance'
        ? 'INSTANCE (Individual)'
        : n.kind === 'value'
        ? `VALUE (${n.upperFramework || 'Literal'})`
        : `CLASS (${n.upperFramework || 'owl:Class'})`;

    const detailRows = formatDetailRows(n);

    const tagPx = tag.length * 6.0 + 24;
    const labelPx = (n.label || '').length * 7.6 + 32;
    const iriPx = (n.iri || '').length * 6.7 + 32;
    const detailMaxPx = detailRows.reduce((max, row) => Math.max(max, row.text.length * 6.6 + 26), 0);

    const w = Math.max(185, Math.ceil(Math.max(tagPx, labelPx, iriPx, detailMaxPx)));
    const headerH = 56;
    const h = detailRows.length > 0 ? headerH + 10 + detailRows.length * 16.5 + 8 : headerH;

    return { w, h, tag, detailRows };
  }

  function rectEdgePoint(cx, cy, hw, hh, tx, ty) {
    const dx = tx - cx;
    const dy = ty - cy;
    if (dx === 0 && dy === 0) return { x: cx, y: cy };
    const scaleX = dx !== 0 ? hw / Math.abs(dx) : Infinity;
    const scaleY = dy !== 0 ? hh / Math.abs(dy) : Infinity;
    const t = Math.min(scaleX, scaleY);
    return { x: cx + dx * t, y: cy + dy * t };
  }

  function renderSvgGraph(model, selectedNodeId, selectedEdgeId) {
    let maxRight = 920;
    let maxBottom = 640;
    for (const n of model.nodes || []) {
      n._metrics = measureOntologyNode(n);
      const right = n.x + n._metrics.w / 2 + 50;
      const bottom = n.y + n._metrics.h / 2 + 50;
      if (right > maxRight) maxRight = Math.ceil(right);
      if (bottom > maxBottom) maxBottom = Math.ceil(bottom);
    }

    const defs = `
      <defs>
        <marker id="ont-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#334155" />
        </marker>
        <marker id="ont-arrow-sel" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#2563eb" />
        </marker>
      </defs>
    `;

    const edgeLines = [];
    for (const e of model.edges || []) {
      const s = model.nodes.find((n) => n.id === e.source);
      const t = model.nodes.find((n) => n.id === e.target);
      if (!s || !t) continue;
      const isSel = e.id === selectedEdgeId;

      const pStart = rectEdgePoint(s.x, s.y, s._metrics.w / 2 + 2, s._metrics.h / 2 + 2, t.x, t.y);
      const pEnd = rectEdgePoint(t.x, t.y, t._metrics.w / 2 + 4, t._metrics.h / 2 + 4, s.x, s.y);

      const mx = (pStart.x + pEnd.x) / 2;
      const my = (pStart.y + pEnd.y) / 2;
      const baseProp = e.prop.split(' ')[0];
      const modePrefix =
        e.patternMode === 'OPTIONAL' ? 'OPT: ' : e.patternMode === 'MINUS' ? 'MINUS: ' : '';
      const cleanLabel = `${modePrefix}${baseProp}`;
      const isSubClass = baseProp === 'rdfs:subClassOf';
      const pillW = cleanLabel.length * 7 + 14;

      const strokeCol = isSel
        ? '#2563eb'
        : e.patternMode === 'OPTIONAL'
        ? '#d97706'
        : e.patternMode === 'MINUS'
        ? '#dc2626'
        : isSubClass
        ? '#0284c7'
        : '#475569';

      const dashArr =
        e.patternMode === 'OPTIONAL' || e.patternMode === 'MINUS' || baseProp === 'rdf:type'
          ? '5,3'
          : 'none';

      edgeLines.push(`
        <g class="ont-svg-edge" data-eid="${e.id}" style="cursor:pointer;">
          <line x1="${pStart.x}" y1="${pStart.y}" x2="${pEnd.x}" y2="${pEnd.y}"
            stroke="${strokeCol}"
            stroke-width="${isSel ? 2.6 : 1.7}"
            stroke-dasharray="${dashArr}"
            marker-end="url(#${isSel ? 'ont-arrow-sel' : 'ont-arrow'})" />
          <rect x="${mx - pillW / 2}" y="${my - 10}" width="${pillW}" height="19" rx="4"
            fill="${isSel ? '#dbeafe' : e.patternMode === 'OPTIONAL' ? '#fef3c7' : '#ffffff'}"
            stroke="${isSel ? '#2563eb' : '#cbd5e1'}" stroke-width="1" />
          <text x="${mx}" y="${my + 3.5}" text-anchor="middle" font-size="11" font-family="Consolas,monospace" font-weight="700"
            fill="${isSel ? '#1d4ed8' : '#0f172a'}">${escapeXml(cleanLabel)}</text>
        </g>
      `);
    }

    const nodeBoxes = [];
    for (const n of model.nodes || []) {
      const isSel = n.id === selectedNodeId;
      const { w, h, tag, detailRows } = n._metrics;
      const left = n.x - w / 2;
      const top = n.y - h / 2;

      const palette =
        n.kind === 'variable'
          ? { fill: '#fffbeb', stroke: isSel ? '#2563eb' : '#d97706', badge: '#fef3c7', badgeText: '#92400e' }
          : n.kind === 'instance'
          ? { fill: '#f5f3ff', stroke: isSel ? '#2563eb' : '#7c3aed', badge: '#ede9fe', badgeText: '#5b21b6' }
          : n.kind === 'value'
          ? { fill: '#ecfdf5', stroke: isSel ? '#2563eb' : '#059669', badge: '#d1fae5', badgeText: '#065f46' }
          : { fill: '#eff6ff', stroke: isSel ? '#2563eb' : '#0284c7', badge: '#dbeafe', badgeText: '#1e40af' };

      let detailSvg = '';
      if (detailRows.length > 0) {
        const dividerY = top + 56;
        detailSvg += `<line x1="${left + 8}" y1="${dividerY}" x2="${left + w - 8}" y2="${dividerY}" stroke="${palette.stroke}" stroke-opacity="0.35" stroke-width="1" />`;
        let yCursor = dividerY + 14;
        for (const row of detailRows) {
          detailSvg += `<text x="${left + 12}" y="${yCursor}" font-size="11" font-family="Consolas,monospace"
            fill="${row.kind === 'rest' ? '#1d4ed8' : '#1e293b'}">${escapeXml(row.text)}</text>`;
          yCursor += 16.5;
        }
      }

      nodeBoxes.push(`
        <g class="ont-svg-node" data-nid="${n.id}" style="cursor:grab;">
          <rect x="${left}" y="${top}" width="${w}" height="${h}" rx="${n.kind === 'variable' ? 16 : n.kind === 'value' ? 3 : 8}"
            fill="${palette.fill}" stroke="${palette.stroke}" stroke-width="${isSel ? 2.6 : 1.6}"
            stroke-dasharray="${n.kind === 'variable' ? '6,3' : 'none'}" />
          <rect x="${left + 8}" y="${top + 6}" width="${w - 16}" height="16" rx="3" fill="${palette.badge}" />
          <text x="${n.x}" y="${top + 17}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${palette.badgeText}">${escapeXml(tag)}</text>
          <text x="${n.x}" y="${top + 35}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">${escapeXml(n.label)}</text>
          <text x="${n.x}" y="${top + 49}" text-anchor="middle" font-size="11" font-family="Consolas,monospace" fill="#475569">${escapeXml(n.iri)}</text>
          ${detailSvg}
        </g>
      `);
    }

    return `<svg id="ont-canvas-svg" width="${maxRight}" height="${maxBottom}" viewBox="0 0 ${maxRight} ${maxBottom}" xmlns="http://www.w3.org/2000/svg" style="background:#ffffff;border:1px solid #94a3b8;border-radius:6px;user-select:none;">
      ${defs}
      ${edgeLines.join('\n')}
      ${nodeBoxes.join('\n')}
    </svg>`;
  }

  // ==================== 4. INTERACTIVE DUAL-MODE MODAL STUDIO (.TTL & BIDIRECTIONAL .RQ) ====================
  function openModal(options = {}) {
    const opts = typeof options === 'function' ? { onApplyTurtle: options } : options;
    let studioMode = opts.initialMode === 'sparql' ? 'sparql' : 'ontology';

    let model =
      studioMode === 'sparql' && opts.initialSparqlText
        ? parseSparqlToModel(opts.initialSparqlText)
        : studioMode === 'sparql'
        ? SPARQL_PRESETS['Query All InformationObjects & Labels (DUL / BFO)']()
        : ONTOLOGY_PRESETS['BFO + CCO Linguistic Sign & Utterance Model']();

    if (!model.sparqlMeta) {
      model.sparqlMeta = { queryForm: 'SELECT', distinct: true, projectedVars: '*', orderBy: '', limit: '100', filters: [] };
    }

    let selectedNodeId = model.nodes[0]?.id || null;
    let selectedEdgeId = null;
    let queryFileName = opts.initialQueryName || 'CustomTypologyQuery.rq';

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:1420px;height:93vh;">
        <!-- Clean Single-Line XP/Aero Window Titlebar -->
        <div id="topbar">
          <strong>🕸️ Visual Ontology & SPARQL Studio</strong>
          <div class="topbar-actions">
            <button type="button" class="btn danger" id="vos-close">Close</button>
          </div>
        </div>

        <!-- Bar 1: Target Artifact (.ttl vs Separate .rq) + Preset Loader -->
        <div class="row" style="padding:7px 14px;border-bottom:1px solid var(--card-border);background:var(--th-bg);justify-content:space-between;gap:10px;">
          <div class="row" style="gap:8px;">
            <label style="font-size:12px;font-weight:700;">Target File Type:
              <select id="vos-mode-sel" style="font-weight:700;padding:4px 8px;">
                <option value="ontology" ${studioMode === 'ontology' ? 'selected' : ''}>1. Ontology Schema / Instances (.ttl)</option>
                <option value="sparql" ${studioMode === 'sparql' ? 'selected' : ''}>2. Separate SPARQL Query File (.rq)</option>
              </select>
            </label>
          </div>
          <div class="row" style="gap:6px;">
            <select id="vos-preset" style="max-width:340px;padding:4px 8px;"></select>
            <button type="button" class="btn secondary" id="vos-load-preset" style="padding:5px 10px;">Load Preset</button>
          </div>
        </div>

        <!-- Bar 2: Graph Node & Property Modeling Ribbon -->
        <div class="row" style="padding:7px 14px;border-bottom:1px solid var(--card-border);background:var(--card-bg);gap:7px;">
          <button type="button" class="btn" id="vos-add-var" style="background:linear-gradient(180deg,#fbbf24 0%,#d97706 100%);border-color:#92400e;">+ Add SPARQL ?Variable</button>
          <button type="button" class="btn" id="vos-add-class">+ Add Class</button>
          <button type="button" class="btn" id="vos-add-inst">+ Add Instance</button>
          <button type="button" class="btn" id="vos-add-val">+ Add Literal Value</button>
          <button type="button" class="btn secondary" id="vos-add-edge">+ Connect Nodes (Triple / Property)</button>
          <button type="button" class="btn ghost" id="vos-auto-layout">Auto-Layout</button>
          <span style="font-size:11.5px;color:var(--muted);margin-left:auto;">Drag nodes to arrange; click any node or arrow to edit.</span>
        </div>

        <div style="flex:1;display:grid;grid-template-columns:1.55fr 1fr;overflow:hidden;">
          <!-- Left: Interactive Graph + Live Bidirectional Output (.ttl OR .rq) -->
          <div style="display:flex;flex-direction:column;overflow:hidden;border-right:1px solid var(--card-border);">
            <div id="vos-canvas-host" style="flex:1;overflow:auto;padding:12px;background:var(--workspace-bg);"></div>

            <div style="padding:10px 14px;background:#0b1324;color:#e2e8f0;border-top:1px solid #334155;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <div class="row">
                  <strong id="vos-code-title" style="font-size:12.5px;"></strong>
                  <input id="vos-rq-filename" value="${queryFileName}" style="display:none;padding:3px 7px;font-size:11.5px;width:210px;" title="Separate SPARQL file name (.rq)" />
                </div>
                <div class="row" style="gap:6px;">
                  <button type="button" class="btn ghost" id="vos-parse-to-visual" style="display:none;" title="Parse edited SPARQL code below back onto the visual canvas">↑ Parse SPARQL → Visual Graph</button>
                  <button type="button" class="btn ghost" id="vos-copy-code">Copy Code</button>
                  <button type="button" class="btn secondary" id="vos-export-file">Export File</button>
                  <button type="button" class="btn" id="vos-primary-action"></button>
                </div>
              </div>
              <textarea id="vos-code-out" class="mono" rows="7" style="width:100%;background:#111d36;color:#a7f3d0;border:1px solid #365285;"></textarea>
            </div>
          </div>

          <!-- Right: Inspector -->
          <div id="vos-inspector" style="overflow:auto;padding:16px;background:var(--modal-bg);color:var(--text);"></div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    modal.querySelector('#vos-close').onclick = () => modal.remove();

    function populatePresetDropdown() {
      const sel = modal.querySelector('#vos-preset');
      const map = studioMode === 'sparql' ? SPARQL_PRESETS : ONTOLOGY_PRESETS;
      sel.innerHTML = Object.keys(map).map((k) => `<option>${k}</option>`).join('');
    }

    function syncOutputBox() {
      const codeBox = modal.querySelector('#vos-code-out');
      const titleEl = modal.querySelector('#vos-code-title');
      const primaryBtn = modal.querySelector('#vos-primary-action');
      const parseBtn = modal.querySelector('#vos-parse-to-visual');
      const rqNameInp = modal.querySelector('#vos-rq-filename');
      const varBtn = modal.querySelector('#vos-add-var');

      if (studioMode === 'sparql') {
        titleEl.textContent = 'Live Bidirectional SPARQL Query (.rq — Separate from Base .ttl):';
        rqNameInp.style.display = 'inline-block';
        parseBtn.style.display = 'inline-block';
        varBtn.style.display = 'inline-block';
        primaryBtn.textContent = 'Save as Separate .rq Query & Run';
        codeBox.readOnly = false;
        codeBox.value = compileModelToSparql(model);
      } else {
        titleEl.textContent = 'Live Compiled RDF Turtle (.ttl):';
        rqNameInp.style.display = 'none';
        parseBtn.style.display = 'none';
        varBtn.style.display = 'none';
        primaryBtn.textContent = 'Load into Ontology Reasoner & Run Inference';
        codeBox.readOnly = true;
        codeBox.value = compileModelToTurtle(model);
      }
    }

    function refreshAll(skipCodeSync = false) {
      const host = modal.querySelector('#vos-canvas-host');
      host.innerHTML = renderSvgGraph(model, selectedNodeId, selectedEdgeId);

      const svg = host.querySelector('#ont-canvas-svg');
      let draggingNode = null;
      let dragOffset = { x: 0, y: 0 };

      svg.querySelectorAll('.ont-svg-node').forEach((g) => {
        g.onmousedown = (ev) => {
          ev.stopPropagation();
          selectedNodeId = g.dataset.nid;
          selectedEdgeId = null;
          draggingNode = model.nodes.find((n) => n.id === selectedNodeId);
          if (draggingNode) {
            const rect = svg.getBoundingClientRect();
            dragOffset.x = ev.clientX - rect.left - draggingNode.x;
            dragOffset.y = ev.clientY - rect.top - draggingNode.y;
          }
          renderInspector();
        };
      });

      svg.onmousemove = (ev) => {
        if (!draggingNode) return;
        const rect = svg.getBoundingClientRect();
        const halfW = (draggingNode._metrics?.w || 180) / 2 + 12;
        const halfH = (draggingNode._metrics?.h || 60) / 2 + 12;
        draggingNode.x = Math.max(halfW, Math.round(ev.clientX - rect.left - dragOffset.x));
        draggingNode.y = Math.max(halfH, Math.round(ev.clientY - rect.top - dragOffset.y));
        host.innerHTML = renderSvgGraph(model, selectedNodeId, selectedEdgeId);
      };

      window.addEventListener(
        'mouseup',
        () => {
          if (draggingNode) {
            draggingNode = null;
            refreshAll(true);
          }
        },
        { once: true }
      );

      svg.querySelectorAll('.ont-svg-edge').forEach((g) => {
        g.onclick = (ev) => {
          ev.stopPropagation();
          selectedEdgeId = g.dataset.eid;
          selectedNodeId = null;
          refreshAll(true);
        };
      });

      if (!skipCodeSync) syncOutputBox();
      renderInspector();
    }

    function renderInspector() {
      const insp = modal.querySelector('#vos-inspector');
      const meta = model.sparqlMeta || { queryForm: 'SELECT', distinct: true, projectedVars: '*', orderBy: '', limit: '100', filters: [] };

      const sparqlHeaderCard =
        studioMode === 'sparql'
          ? `
        <div class="card" style="padding:10px;border-left:4px solid #f59e0b;margin-bottom:12px;">
          <h4 style="margin:0 0 8px 0;">SPARQL Query Clauses (.rq File Settings)</h4>
          <div class="grid-2" style="margin-bottom:6px;">
            <label style="font-size:12px;">Query Form
              <select id="sq-form" style="width:100%;">
                ${['SELECT', 'CONSTRUCT', 'ASK', 'DESCRIBE']
                  .map((f) => `<option value="${f}" ${meta.queryForm === f ? 'selected' : ''}>${f}</option>`)
                  .join('')}
              </select>
            </label>
            <label style="font-size:12px;">Projected Variables
              <input id="sq-vars" class="mono" value="${meta.projectedVars || '*'}" placeholder="?s ?p ?o or *" style="width:100%;" />
            </label>
            <label style="font-size:12px;">ORDER BY
              <input id="sq-order" class="mono" value="${meta.orderBy || ''}" placeholder="e.g. ?label" style="width:100%;" />
            </label>
            <label style="font-size:12px;">LIMIT
              <input id="sq-limit" class="mono" value="${meta.limit || ''}" placeholder="100" style="width:100%;" />
            </label>
          </div>
          <div class="row" style="justify-content:space-between;margin-top:6px;">
            <label style="font-size:12px;"><input type="checkbox" id="sq-distinct" ${meta.distinct ? 'checked' : ''} /> SELECT DISTINCT</label>
            <button type="button" class="btn ghost" id="sq-add-filter" style="padding:3px 8px;font-size:11px;">+ Add FILTER (...)</button>
          </div>
          ${(meta.filters || [])
            .map(
              (flt, i) => `
            <div class="row" style="margin-top:6px;gap:5px;">
              <span class="mono" style="font-size:11.5px;">FILTER</span>
              <input class="sq-flt-inp mono" data-i="${i}" value="${String(flt).replace(/"/g, '"')}" placeholder='REGEX(STR(?label), "obv", "i")' style="flex:1;" />
              <button type="button" class="btn danger sq-flt-del" data-i="${i}" style="padding:2px 7px;">X</button>
            </div>`
            )
            .join('')}
        </div>`
          : '';

      if (selectedEdgeId) {
        const edge = model.edges.find((e) => e.id === selectedEdgeId);
        if (!edge) return;
        insp.innerHTML = `
          ${sparqlHeaderCard}
          <h3 style="margin-top:0;">${studioMode === 'sparql' ? 'Triple Pattern Edge Inspector' : 'Property / Relation Edge Inspector'}</h3>
          <div class="grid-2" style="margin-bottom:10px;">
            <label>Subject (Source)
              <select id="ve-src" style="width:100%;">
                ${model.nodes.map((n) => `<option value="${n.id}" ${n.id === edge.source ? 'selected' : ''}>${n.iri} (${n.label})</option>`).join('')}
              </select>
            </label>
            <label>Object / Value (Target)
              <select id="ve-tgt" style="width:100%;">
                ${model.nodes.map((n) => `<option value="${n.id}" ${n.id === edge.target ? 'selected' : ''}>${n.iri} (${n.label})</option>`).join('')}
              </select>
            </label>
          </div>
          <label style="display:block;margin-bottom:8px;">Predicate / Property IRI (or <code>?pred</code> variable)
            <input id="ve-prop" class="mono" list="ve-prop-list" value="${edge.prop}" style="width:100%;" />
            <datalist id="ve-prop-list">
              ${COMMON_PROPERTIES.map((p) => `<option value="${p}"></option>`).join('')}
            </datalist>
          </label>
          ${
            studioMode === 'sparql'
              ? `<label style="display:block;margin-bottom:12px;">SPARQL Graph Pattern Scope
                  <select id="ve-pmode" style="width:100%;">
                    <option value="REQUIRED" ${(edge.patternMode || 'REQUIRED') === 'REQUIRED' ? 'selected' : ''}>Required Triple Pattern</option>
                    <option value="OPTIONAL" ${edge.patternMode === 'OPTIONAL' ? 'selected' : ''}>OPTIONAL { ... } Block</option>
                    <option value="MINUS" ${edge.patternMode === 'MINUS' ? 'selected' : ''}>MINUS { ... } Negation Block</option>
                  </select>
                </label>`
              : `<label style="display:block;margin-bottom:12px;">OWL Property Characteristic
                  <select id="ve-char" style="width:100%;">
                    ${['', 'DatatypeProperty', 'TransitiveProperty', 'SymmetricProperty', 'FunctionalProperty', 'InverseFunctionalProperty', 'AsymmetricProperty']
                      .map((c) => `<option value="${c}" ${edge.propChar === c ? 'selected' : ''}>${c || 'Standard OWL ObjectProperty'}</option>`)
                      .join('')}
                  </select>
                </label>`
          }
          <button type="button" class="btn danger" id="ve-del">Delete Edge</button>
        `;
        bindSparqlHeaderEvents(insp, meta);
        insp.querySelector('#ve-src').onchange = (e) => { edge.source = e.target.value; refreshAll(); };
        insp.querySelector('#ve-tgt').onchange = (e) => { edge.target = e.target.value; refreshAll(); };
        insp.querySelector('#ve-prop').oninput = (e) => { edge.prop = e.target.value; refreshAll(); };
        const pmodeSel = insp.querySelector('#ve-pmode');
        if (pmodeSel) pmodeSel.onchange = (e) => { edge.patternMode = e.target.value; refreshAll(); };
        const charSel = insp.querySelector('#ve-char');
        if (charSel) charSel.onchange = (e) => { edge.propChar = e.target.value; refreshAll(); };
        insp.querySelector('#ve-del').onclick = () => {
          model.edges = model.edges.filter((x) => x.id !== edge.id);
          selectedEdgeId = null;
          refreshAll();
        };
        return;
      }

      const node = model.nodes.find((n) => n.id === selectedNodeId) || model.nodes[0];
      if (!node) {
        insp.innerHTML = `${sparqlHeaderCard}<p>Add a SPARQL variable, class, instance, or literal value above to begin.</p>`;
        bindSparqlHeaderEvents(insp, meta);
        return;
      }
      selectedNodeId = node.id;

      insp.innerHTML = `
        ${sparqlHeaderCard}
        <h3 style="margin-top:0;">Selected ${
          node.kind === 'variable'
            ? 'SPARQL Variable'
            : node.kind === 'instance'
            ? 'Instance (Individual)'
            : node.kind === 'value'
            ? 'Literal Value'
            : 'Ontology Class'
        } Inspector</h3>
        <div class="grid-2" style="margin-bottom:8px;">
          <label>Node Kind
            <select id="vn-kind" style="width:100%;">
              <option value="variable" ${node.kind === 'variable' ? 'selected' : ''}>SPARQL Variable (?var)</option>
              <option value="class" ${node.kind === 'class' ? 'selected' : ''}>OWL Class (owl:Class)</option>
              <option value="instance" ${node.kind === 'instance' ? 'selected' : ''}>Named Instance (Individual)</option>
              <option value="value" ${node.kind === 'value' ? 'selected' : ''}>Datatype / Literal Value</option>
            </select>
          </label>
          <label>Ontology / Role Tag
            <input id="vn-upper" list="vn-upper-list" value="${node.upperFramework || ''}" style="width:100%;" />
            <datalist id="vn-upper-list">
              ${UPPER_ANCHORS.map((u) => `<option value="${u}"></option>`).join('')}
            </datalist>
          </label>
          <label>Display Label
            <input id="vn-label" value="${node.label}" style="width:100%;" />
          </label>
          <label>${
            node.kind === 'variable'
              ? 'Variable Name (e.g., ?morpheme)'
              : node.kind === 'value'
              ? 'Literal Value (e.g., "OBV")'
              : 'CURIE / IRI (e.g., dul:InformationObject)'
          }
            <input id="vn-iri" class="mono" value="${node.iri}" style="width:100%;" />
          </label>
        </div>

        <div class="row" style="margin-bottom:12px;">
          <button type="button" class="btn secondary" id="vn-quick-sub">
            ${studioMode === 'sparql' ? '+ Connect New ?Variable Pattern' : '+ Add Subclass / Instance Child'}
          </button>
          <button type="button" class="btn danger" id="vn-del">Delete Node</button>
        </div>

        <hr style="border-color:var(--card-border);" />
        <div class="row" style="justify-content:space-between;margin-bottom:6px;">
          <h4 style="margin:0;">${studioMode === 'sparql' ? 'Inline Property-Variable Patterns' : 'Datatype Properties & Values'}</h4>
          <button type="button" class="btn ghost" id="vn-add-dp" style="padding:4px 9px;font-size:11.5px;">+ Add Property</button>
        </div>
        ${(node.dataProps || [])
          .map(
            (dp, i) => `
          <div class="row" style="margin-bottom:6px;gap:5px;">
            <input class="vn-dp-prop mono" data-i="${i}" value="${dp.prop}" placeholder="rdfs:label" style="width:130px;" />
            <input class="vn-dp-val" data-i="${i}" value="${dp.value}" placeholder="${studioMode === 'sparql' ? '?val or literal' : 'Value'}" style="flex:1;" />
            <select class="vn-dp-dt mono" data-i="${i}" style="width:105px;">
              ${['xsd:string', 'xsd:integer', 'xsd:decimal', 'xsd:boolean']
                .map((dt) => `<option ${dp.datatype === dt ? 'selected' : ''}>${dt}</option>`)
                .join('')}
            </select>
            <button type="button" class="btn danger vn-dp-del" data-i="${i}" style="padding:3px 7px;">X</button>
          </div>`
          )
          .join('')}

        ${
          node.kind === 'class' && studioMode === 'ontology'
            ? `
          <hr style="border-color:var(--card-border);" />
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <h4 style="margin:0;">OWL Class Restrictions (∃ / ∀ / Cardinality)</h4>
            <button type="button" class="btn ghost" id="vn-add-rest" style="padding:4px 9px;font-size:11.5px;">+ Add Restriction</button>
          </div>
          ${(node.restrictions || [])
            .map(
              (r, i) => `
            <div class="row" style="margin-bottom:6px;gap:5px;">
              <select class="vn-r-q" data-i="${i}" style="width:85px;">
                <option value="some" ${r.quantifier === 'some' ? 'selected' : ''}>∃ some</option>
                <option value="only" ${r.quantifier === 'only' ? 'selected' : ''}>∀ only</option>
                <option value="exact1" ${r.quantifier === 'exact1' ? 'selected' : ''}>=1 exact</option>
              </select>
              <input class="vn-r-prop mono" data-i="${i}" value="${r.prop}" placeholder=":hasPart" style="width:115px;" />
              <input class="vn-r-fill mono" data-i="${i}" value="${r.filler}" placeholder=":Morpheme" style="flex:1;" />
              <button type="button" class="btn danger vn-r-del" data-i="${i}" style="padding:3px 7px;">X</button>
            </div>`
            )
            .join('')}`
            : ''
        }
      `;

      bindSparqlHeaderEvents(insp, meta);
      insp.querySelector('#vn-kind').onchange = (e) => { node.kind = e.target.value; refreshAll(); };
      insp.querySelector('#vn-upper').oninput = (e) => { node.upperFramework = e.target.value; refreshAll(); };
      insp.querySelector('#vn-label').oninput = (e) => { node.label = e.target.value; refreshAll(); };
      insp.querySelector('#vn-iri').oninput = (e) => { node.iri = e.target.value; refreshAll(); };

      insp.querySelector('#vn-quick-sub').onclick = () => {
        if (studioMode === 'sparql') {
          const vNum = model.nodes.length + 1;
          const vNode = {
            id: nextId(),
            kind: 'variable',
            iri: `?val_${vNum}`,
            label: `Variable ?val_${vNum}`,
            upperFramework: 'SPARQL Variable',
            x: node.x + 220,
            y: node.y + 90,
            dataProps: [],
            restrictions: []
          };
          model.nodes.push(vNode);
          model.edges.push({
            id: nextEdgeId(),
            source: node.id,
            target: vNode.id,
            prop: 'rdfs:label',
            propChar: '',
            patternMode: 'OPTIONAL'
          });
          selectedNodeId = vNode.id;
          refreshAll();
          return;
        }

        const isClass = node.kind === 'class';
        const child = {
          id: nextId(),
          kind: isClass ? 'class' : 'instance',
          iri: isClass ? `:SubClass_${model.nodes.length + 1}` : `:Instance_${model.nodes.length + 1}`,
          label: isClass ? `SubClass ${model.nodes.length + 1}` : `Instance ${model.nodes.length + 1}`,
          upperFramework: isClass ? 'owl:Class' : 'Individual',
          x: node.x + 40,
          y: node.y + (node._metrics?.h || 60) + 95,
          dataProps: [],
          restrictions: []
        };
        model.nodes.push(child);
        model.edges.push({
          id: nextEdgeId(),
          source: child.id,
          target: node.id,
          prop: isClass ? 'rdfs:subClassOf' : 'rdf:type',
          propChar: '',
          patternMode: 'REQUIRED'
        });
        selectedNodeId = child.id;
        refreshAll();
      };

      insp.querySelector('#vn-del').onclick = () => {
        model.nodes = model.nodes.filter((x) => x.id !== node.id);
        model.edges = model.edges.filter((e) => e.source !== node.id && e.target !== node.id);
        selectedNodeId = model.nodes[0]?.id || null;
        refreshAll();
      };

      insp.querySelector('#vn-add-dp').onclick = () => {
        if (!Array.isArray(node.dataProps)) node.dataProps = [];
        node.dataProps.push({
          prop: 'rdfs:label',
          value: studioMode === 'sparql' ? `?lbl_${node.dataProps.length + 1}` : 'val',
          datatype: 'xsd:string'
        });
        refreshAll();
      };
      insp.querySelectorAll('.vn-dp-prop').forEach((inp) => {
        inp.oninput = () => { node.dataProps[Number(inp.dataset.i)].prop = inp.value; refreshAll(); };
      });
      insp.querySelectorAll('.vn-dp-val').forEach((inp) => {
        inp.oninput = () => { node.dataProps[Number(inp.dataset.i)].value = inp.value; refreshAll(); };
      });
      insp.querySelectorAll('.vn-dp-dt').forEach((sel) => {
        sel.onchange = () => { node.dataProps[Number(sel.dataset.i)].datatype = sel.value; refreshAll(); };
      });
      insp.querySelectorAll('.vn-dp-del').forEach((btn) => {
        btn.onclick = () => { node.dataProps.splice(Number(btn.dataset.i), 1); refreshAll(); };
      });

      const addRestBtn = insp.querySelector('#vn-add-rest');
      if (addRestBtn) {
        addRestBtn.onclick = () => {
          if (!Array.isArray(node.restrictions)) node.restrictions = [];
          node.restrictions.push({ quantifier: 'some', prop: ':hasProperty', filler: ':TargetClass' });
          refreshAll();
        };
      }
      insp.querySelectorAll('.vn-r-q').forEach((sel) => {
        sel.onchange = () => { node.restrictions[Number(sel.dataset.i)].quantifier = sel.value; refreshAll(); };
      });
      insp.querySelectorAll('.vn-r-prop').forEach((inp) => {
        inp.oninput = () => { node.restrictions[Number(inp.dataset.i)].prop = inp.value; refreshAll(); };
      });
      insp.querySelectorAll('.vn-r-fill').forEach((inp) => {
        inp.oninput = () => { node.restrictions[Number(inp.dataset.i)].filler = inp.value; refreshAll(); };
      });
      insp.querySelectorAll('.vn-r-del').forEach((btn) => {
        btn.onclick = () => { node.restrictions.splice(Number(btn.dataset.i), 1); refreshAll(); };
      });
    }

    function bindSparqlHeaderEvents(insp, meta) {
      if (studioMode !== 'sparql') return;
      insp.querySelector('#sq-form').onchange = (e) => { meta.queryForm = e.target.value; syncOutputBox(); };
      insp.querySelector('#sq-vars').oninput = (e) => { meta.projectedVars = e.target.value; syncOutputBox(); };
      insp.querySelector('#sq-order').oninput = (e) => { meta.orderBy = e.target.value; syncOutputBox(); };
      insp.querySelector('#sq-limit').oninput = (e) => { meta.limit = e.target.value; syncOutputBox(); };
      insp.querySelector('#sq-distinct').onchange = (e) => { meta.distinct = e.target.checked; syncOutputBox(); };
      insp.querySelector('#sq-add-filter').onclick = () => {
        if (!Array.isArray(meta.filters)) meta.filters = [];
        meta.filters.push('BOUND(?label)');
        refreshAll();
      };
      insp.querySelectorAll('.sq-flt-inp').forEach((inp) => {
        inp.oninput = () => { meta.filters[Number(inp.dataset.i)] = inp.value; syncOutputBox(); };
      });
      insp.querySelectorAll('.sq-flt-del').forEach((btn) => {
        btn.onclick = () => { meta.filters.splice(Number(btn.dataset.i), 1); refreshAll(); };
      });
    }

    modal.querySelector('#vos-mode-sel').onchange = (e) => {
      studioMode = e.target.value;
      populatePresetDropdown();
      model =
        studioMode === 'sparql'
          ? SPARQL_PRESETS['Query All InformationObjects & Labels (DUL / BFO)']()
          : ONTOLOGY_PRESETS['BFO + CCO Linguistic Sign & Utterance Model']();
      selectedNodeId = model.nodes[0]?.id || null;
      selectedEdgeId = null;
      refreshAll();
    };

    modal.querySelector('#vos-load-preset').onclick = () => {
      const key = modal.querySelector('#vos-preset').value;
      const map = studioMode === 'sparql' ? SPARQL_PRESETS : ONTOLOGY_PRESETS;
      if (map[key]) {
        model = map[key]();
        selectedNodeId = model.nodes[0]?.id || null;
        selectedEdgeId = null;
        refreshAll();
      }
    };

    modal.querySelector('#vos-parse-to-visual').onclick = () => {
      const rawSparql = modal.querySelector('#vos-code-out').value;
      model = parseSparqlToModel(rawSparql, model);
      selectedNodeId = model.nodes[0]?.id || null;
      selectedEdgeId = null;
      refreshAll(true);
    };

    modal.querySelector('#vos-add-var').onclick = () => {
      const n = {
        id: nextId(),
        kind: 'variable',
        iri: `?var_${model.nodes.length + 1}`,
        label: `Variable ?var_${model.nodes.length + 1}`,
        upperFramework: 'SPARQL Variable',
        x: 200 + (model.nodes.length * 45) % 440,
        y: 120 + (model.nodes.length * 35) % 300,
        dataProps: [],
        restrictions: []
      };
      model.nodes.push(n);
      selectedNodeId = n.id;
      selectedEdgeId = null;
      refreshAll();
    };

    modal.querySelector('#vos-add-class').onclick = () => {
      const n = {
        id: nextId(),
        kind: 'class',
        iri: `:Class_${model.nodes.length + 1}`,
        label: `New Class ${model.nodes.length + 1}`,
        upperFramework: 'owl:Class',
        x: 240 + (model.nodes.length * 45) % 440,
        y: 130 + (model.nodes.length * 35) % 300,
        dataProps: [],
        restrictions: []
      };
      model.nodes.push(n);
      selectedNodeId = n.id;
      selectedEdgeId = null;
      refreshAll();
    };

    modal.querySelector('#vos-add-inst').onclick = () => {
      const n = {
        id: nextId(),
        kind: 'instance',
        iri: `:Individual_${model.nodes.length + 1}`,
        label: `Instance ${model.nodes.length + 1}`,
        upperFramework: 'Named Individual',
        x: 280 + (model.nodes.length * 45) % 440,
        y: 310 + (model.nodes.length * 30) % 220,
        dataProps: [],
        restrictions: []
      };
      model.nodes.push(n);
      selectedNodeId = n.id;
      selectedEdgeId = null;
      refreshAll();
    };

    modal.querySelector('#vos-add-val').onclick = () => {
      const n = {
        id: nextId(),
        kind: 'value',
        iri: `"Value_${model.nodes.length + 1}"^^xsd:string`,
        label: `"Value ${model.nodes.length + 1}"`,
        upperFramework: 'xsd:string',
        x: 540,
        y: 470,
        dataProps: [],
        restrictions: []
      };
      model.nodes.push(n);
      selectedNodeId = n.id;
      selectedEdgeId = null;
      refreshAll();
    };

    modal.querySelector('#vos-add-edge').onclick = () => {
      if (model.nodes.length < 2) return;
      const src = selectedNodeId || model.nodes[0].id;
      const tgtObj = model.nodes.find((x) => x.id !== src) || model.nodes[1];
      const e = {
        id: nextEdgeId(),
        source: src,
        target: tgtObj.id,
        prop: studioMode === 'sparql' ? 'rdf:type' : 'rdfs:subClassOf',
        propChar: '',
        patternMode: 'REQUIRED'
      };
      model.edges.push(e);
      selectedEdgeId = e.id;
      selectedNodeId = null;
      refreshAll();
    };

    modal.querySelector('#vos-auto-layout').onclick = () => {
      const placeTier = (tierNodes, startY) => {
        if (!tierNodes.length) return startY;
        let curX = 40;
        let maxRowH = 0;
        for (const n of tierNodes) {
          const m = measureOntologyNode(n);
          n.x = curX + m.w / 2;
          n.y = startY + m.h / 2;
          curX += m.w + 48;
          if (m.h > maxRowH) maxRowH = m.h;
        }
        return startY + maxRowH + 85;
      };

      let nextY = 35;
      nextY = placeTier(model.nodes.filter((n) => n.kind === 'variable'), nextY);
      nextY = placeTier(model.nodes.filter((n) => n.kind === 'class'), nextY);
      nextY = placeTier(model.nodes.filter((n) => n.kind === 'instance'), nextY);
      placeTier(model.nodes.filter((n) => n.kind === 'value'), nextY);
      refreshAll();
    };

    modal.querySelector('#vos-copy-code').onclick = () => {
      navigator.clipboard?.writeText(modal.querySelector('#vos-code-out').value);
    };

    modal.querySelector('#vos-export-file').onclick = () => {
      const content = modal.querySelector('#vos-code-out').value;
      const defaultName =
        studioMode === 'sparql'
          ? (modal.querySelector('#vos-rq-filename').value.trim() || 'query.rq')
          : 'ontology_model.ttl';
      window.typologyDesktop?.exportFile({ defaultName, content, isBase64: false });
    };

    modal.querySelector('#vos-primary-action').onclick = () => {
      const code = modal.querySelector('#vos-code-out').value;
      if (studioMode === 'sparql') {
        const fname = modal.querySelector('#vos-rq-filename').value.trim() || 'CustomQuery.rq';
        if (opts.onSaveSparql) opts.onSaveSparql({ name: fname, queryText: code });
      } else if (opts.onApplyTurtle) {
        opts.onApplyTurtle(code);
      }
      modal.remove();
    };

    populatePresetDropdown();
    refreshAll();
  }

  return { openModal, compileModelToTurtle, compileModelToSparql, parseSparqlToModel };
})();