// web/app/mowl_graph_projector.js
// Step 1 of the mOWL-style Ontological Corpus Parser pipeline.
// Projects OWL/RDF/Turtle (.ttl), triple sets, OWL restrictions (DL2Vec/OWL2Vec* style),
// and KnowledgeCatalog/StudioOnto hierarchies into a scope-tagged labeled directed graph.

window.MowlGraphProjector = (() => {
  const DEFAULT_PREFIXES = {
    rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
    owl: 'http://www.w3.org/2002/07/owl#',
    skos: 'http://www.w3.org/2004/02/skos/core#',
    xsd: 'http://www.w3.org/2001/XMLSchema#',
    bfo: 'http://purl.obolibrary.org/obo/',
    dul: 'http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#',
    dlp: 'http://www.loa-cnr.it/ontologies/DOLCE-Lite.owl#',
    cco: 'http://www.ontologyrepository.com/CommonCoreOntologies/',
    '': 'http://typologyindex.org/ont#'
  };

  const ANNOTATION_PREDS = new Set([
    'rdfs:label',
    'rdfs:comment',
    'skos:prefLabel',
    'skos:altLabel',
    'skos:definition',
    'cco:has_text_value'
  ]);

  const DEFAULT_EDGE_WEIGHTS = {
    'rdfs:subClassOf': 1.2,
    'rdf:type': 1.15,
    'owl:equivalentClass': 1.3,
    'rdfs:subPropertyOf': 1.0,
    'skos:broader': 1.0,
    'skos:exactMatch': 1.25
  };

  function compactIri(iri, prefixes = DEFAULT_PREFIXES) {
    const raw = String(iri || '').trim();
    if (!raw) return '';
    if (raw.startsWith('"')) return raw;
    const unwrapped = raw.startsWith('<') && raw.endsWith('>') ? raw.slice(1, -1) : raw;
    for (const [pfx, ns] of Object.entries(prefixes)) {
      if (ns && unwrapped.startsWith(ns)) {
        const local = unwrapped.slice(ns.length);
        return pfx ? `${pfx}:${local}` : `:${local}`;
      }
    }
    return unwrapped;
  }

  function expandTerm(tok, prefixes = DEFAULT_PREFIXES) {
    const t = String(tok || '').trim();
    if (!t) return '';
    if (t === 'a') return `${prefixes.rdf || DEFAULT_PREFIXES.rdf}type`;
    if (t.startsWith('"')) return t;
    if (t.startsWith('<') && t.endsWith('>')) return t.slice(1, -1);
    const idx = t.indexOf(':');
    if (idx >= 0) {
      const pfx = t.slice(0, idx);
      if (prefixes[pfx] !== undefined) return prefixes[pfx] + t.slice(idx + 1);
    }
    return t;
  }

  function cleanLiteral(lit) {
    return String(lit || '')
      .replace(/^"/, '')
      .replace(/"(\^\^[^\s]+|@[a-zA-Z-]+)?$/, '')
      .replace(/\\"/g, '"')
      .trim();
  }

  function createEmptyGraph(meta = {}) {
    return {
      createdAt: new Date().toISOString(),
      scopeKey: meta.scopeKey || 'default',
      source: meta.source || 'mowl-projection',
      prefixes: { ...DEFAULT_PREFIXES, ...(meta.prefixes || {}) },
      nodes: new Map(),
      edges: [],
      adj: new Map(),
      revAdj: new Map(),
      _edgeKeys: new Set()
    };
  }

  function ensureNode(graph, rawId, patch = {}) {
    const id = compactIri(rawId, graph.prefixes);
    if (!id || id.startsWith('"') || id.startsWith('[')) return null;

    if (!graph.nodes.has(id)) {
      const localName = id.includes(':') ? id.split(':').pop() : id;
      graph.nodes.set(id, {
        id,
        iri: expandTerm(id, graph.prefixes),
        label: patch.label || localName || id,
        kind: patch.kind || 'entity',
        ontology: patch.ontology || 'Custom',
        annotations: []
      });
    }

    const node = graph.nodes.get(id);
    if (patch.label && (!node.label || node.label === node.id || node.label === node.id.split(':').pop())) {
      node.label = patch.label;
    }
    if (patch.kind && node.kind === 'entity') node.kind = patch.kind;
    if (patch.ontology && node.ontology === 'Custom') node.ontology = patch.ontology;
    if (patch.annotation) {
      const ann = cleanLiteral(patch.annotation);
      if (ann && !node.annotations.includes(ann)) node.annotations.push(ann);
    }
    return node;
  }

  function addEdge(graph, rawSource, rawRel, rawTarget, opts = {}) {
    const source = compactIri(rawSource, graph.prefixes);
    const relation = compactIri(rawRel, graph.prefixes);
    const target = compactIri(rawTarget, graph.prefixes);
    if (!source || !relation || !target) return false;
    if (source.startsWith('"') || target.startsWith('"')) return false;

    ensureNode(graph, source, opts.sourcePatch || {});
    ensureNode(graph, target, opts.targetPatch || {});

    const key = `${source}|${relation}|${target}`;
    if (graph._edgeKeys.has(key)) return false;
    graph._edgeKeys.add(key);

    const weight = Number.isFinite(opts.weight)
      ? opts.weight
      : (DEFAULT_EDGE_WEIGHTS[relation] ?? 1.0);
    const inferred = Boolean(opts.inferred);

    const edge = { source, relation, target, weight, inferred };
    graph.edges.push(edge);

    if (!graph.adj.has(source)) graph.adj.set(source, []);
    graph.adj.get(source).push({ relation, target, weight, inferred });

    if (!graph.revAdj.has(target)) graph.revAdj.set(target, []);
    graph.revAdj.get(target).push({ relation, source, weight, inferred });

    if (opts.bidirectional) {
      const revRel = `inv:${relation}`;
      const revKey = `${target}|${revRel}|${source}`;
      if (!graph._edgeKeys.has(revKey)) {
        graph._edgeKeys.add(revKey);
        const revWeight = Number((weight * 0.75).toFixed(3));
        graph.edges.push({ source: target, relation: revRel, target: source, weight: revWeight, inferred: true });
        if (!graph.adj.has(target)) graph.adj.set(target, []);
        graph.adj.get(target).push({ relation: revRel, target: source, weight: revWeight, inferred: true });
        if (!graph.revAdj.has(source)) graph.revAdj.set(source, []);
        graph.revAdj.get(source).push({ relation: revRel, source: target, weight: revWeight, inferred: true });
      }
    }

    return true;
  }

  function projectOwlRestriction(graph, subjCompact, restrictionBlock, opts = {}) {
    const propMatch = restrictionBlock.match(/owl:onProperty\s+([^\s;\]]+)/);
    const fillerMatch = restrictionBlock.match(
      /(?:owl:someValuesFrom|owl:allValuesFrom|owl:onClass|owl:hasValue)\s+([^\s;\]]+)/
    );
    if (!propMatch || !fillerMatch) return false;
    const rel = compactIri(expandTerm(propMatch[1], graph.prefixes), graph.prefixes);
    const filler = compactIri(expandTerm(fillerMatch[1], graph.prefixes), graph.prefixes);
    return addEdge(graph, subjCompact, rel, filler, {
      ...opts,
      weight: 1.1,
      sourcePatch: { kind: 'class' },
      targetPatch: { kind: 'class' }
    });
  }

  function projectFromTurtle(ttlText, opts = {}) {
    const graph = opts.targetGraph || createEmptyGraph({ source: opts.source || 'turtle', scopeKey: opts.scopeKey || 'default' });
    const raw = String(ttlText || '');
    if (!raw.trim()) return graph;

    for (const m of raw.matchAll(/@prefix\s+([a-zA-Z0-9_-]*):\s*<([^>]+)>\s*\./g)) {
      graph.prefixes[m[1]] = m[2];
    }

    const cleaned = raw
      .replace(/@prefix[^\n]+\n?/g, '')
      .replace(/#[^\n]*/g, '');

    const statements = cleaned.split(/\.\s*(?:\n|$)/);
    for (const stmt of statements) {
      const trimmed = stmt.trim();
      if (!trimmed) continue;

      const parts = [];
      let buf = '';
      let bracketDepth = 0;
      let inQuotes = false;
      for (let i = 0; i < trimmed.length; i++) {
        const ch = trimmed[i];
        if (ch === '"' && trimmed[i - 1] !== '\\') inQuotes = !inQuotes;
        if (!inQuotes) {
          if (ch === '[') bracketDepth++;
          else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
          if (ch === ';' && bracketDepth === 0) {
            parts.push(buf.trim());
            buf = '';
            continue;
          }
        }
        buf += ch;
      }
      if (buf.trim()) parts.push(buf.trim());
      if (!parts.length) continue;

      const firstMatch = parts[0].match(/^([^\s]+)\s+([^\s]+)\s+([\s\S]+)$/);
      if (!firstMatch) continue;

      const subj = compactIri(expandTerm(firstMatch[1], graph.prefixes), graph.prefixes);
      const predObjPairs = [[firstMatch[2], firstMatch[3].trim()]];

      for (let i = 1; i < parts.length; i++) {
        const poMatch = parts[i].match(/^([^\s]+)\s+([\s\S]+)$/);
        if (poMatch) predObjPairs.push([poMatch[1], poMatch[2].trim()]);
      }

      for (const [predRaw, objRaw] of predObjPairs) {
        const pred = compactIri(expandTerm(predRaw, graph.prefixes), graph.prefixes);

        if (objRaw.startsWith('[') && /owl:Restriction/.test(objRaw)) {
          projectOwlRestriction(graph, subj, objRaw, opts);
          continue;
        }

        if (objRaw.startsWith('"')) {
          const textVal = cleanLiteral(objRaw);
          if (pred === 'rdfs:label' || pred === 'skos:prefLabel') {
            ensureNode(graph, subj, { label: textVal, annotation: textVal, ontology: opts.ontologyName || 'Custom' });
          } else if (ANNOTATION_PREDS.has(pred)) {
            ensureNode(graph, subj, { annotation: textVal, ontology: opts.ontologyName || 'Custom' });
          }
          continue;
        }

        const objects = objRaw.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
        for (const oTok of objects) {
          const obj = compactIri(expandTerm(oTok, graph.prefixes), graph.prefixes);
          if (pred === 'rdf:type' && (obj === 'owl:Class' || obj === 'rdfs:Class')) {
            ensureNode(graph, subj, { kind: 'class', ontology: opts.ontologyName || 'Custom' });
            continue;
          }
          if (pred === 'rdf:type' && /Property$/.test(obj)) {
            ensureNode(graph, subj, { kind: 'property', ontology: opts.ontologyName || 'Custom' });
            continue;
          }
          if (pred === 'rdf:type' && obj === 'owl:NamedIndividual') {
            ensureNode(graph, subj, { kind: 'instance', ontology: opts.ontologyName || 'Custom' });
            continue;
          }

          const srcKind = pred === 'rdfs:subClassOf' ? 'class' : pred === 'rdf:type' ? 'instance' : undefined;
          const tgtKind = pred === 'rdfs:subClassOf' || pred === 'rdf:type' ? 'class' : undefined;
          addEdge(graph, subj, pred, obj, {
            bidirectional: opts.bidirectional !== false,
            inferred: Boolean(opts.inferred),
            sourcePatch: { kind: srcKind, ontology: opts.ontologyName || 'Custom' },
            targetPatch: { kind: tgtKind }
          });
        }
      }
    }

    return graph;
  }

  function projectFromTriples(triples = [], opts = {}) {
    const graph = opts.targetGraph || createEmptyGraph({ source: opts.source || 'triples', scopeKey: opts.scopeKey || 'default' });
    for (const t of triples || []) {
      if (!t || !t.s || !t.p || !t.o) continue;
      const s = compactIri(t.s, graph.prefixes);
      const p = compactIri(t.p, graph.prefixes);
      const o = compactIri(t.o, graph.prefixes);

      if (o.startsWith('"')) {
        const textVal = cleanLiteral(o);
        ensureNode(graph, s, {
          label: p === 'rdfs:label' ? textVal : undefined,
          annotation: textVal,
          ontology: t.sourceOnt || 'Custom'
        });
        continue;
      }

      if (p === 'rdf:type' && (o === 'owl:Class' || o === 'rdfs:Class')) {
        ensureNode(graph, s, { kind: 'class', ontology: t.sourceOnt || 'Custom' });
        continue;
      }

      addEdge(graph, s, p, o, {
        bidirectional: opts.bidirectional !== false,
        inferred: Boolean(t.inferred),
        sourcePatch: { ontology: t.sourceOnt || 'Custom' }
      });
    }
    return graph;
  }

  function mergeCatalogHierarchy(graph = null, ontFilter = 'ALL', opts = {}) {
    const g = graph || createEmptyGraph({ source: 'catalog-hierarchy', scopeKey: opts.scopeKey || 'default' });
    const builtins = window.KnowledgeCatalog?.BUILTIN_ENTITIES || [];
    const customs = window.StudioOnto?.getCustomHierarchyEntities?.() || [];
    const all = [...builtins, ...customs];

    for (const ent of all) {
      if (ent.kind !== 'Ontology Class' && ent.kind !== 'Ontology Property') continue;
      if (ontFilter && ontFilter !== 'ALL' && ent.ontology !== ontFilter) continue;

      const nodeKind = ent.kind === 'Ontology Property' ? 'property' : 'class';
      ensureNode(g, ent.id, {
        label: ent.name || ent.id,
        kind: nodeKind,
        ontology: ent.ontology || 'Catalog',
        annotation: ent.description || ''
      });

      if (ent.parentId) {
        const rel = nodeKind === 'property' ? 'rdfs:subPropertyOf' : 'rdfs:subClassOf';
        addEdge(g, ent.id, rel, ent.parentId, {
          bidirectional: opts.bidirectional !== false,
          sourcePatch: { kind: nodeKind, ontology: ent.ontology || 'Catalog' },
          targetPatch: { kind: nodeKind }
        });
      }
    }

    return g;
  }

  function projectFromActiveWorkspace(opts = {}) {
    const graph = createEmptyGraph({
      source: 'workspace-ontologies',
      scopeKey: opts.scopeKey || 'default'
    });
    if (opts.includeCatalog !== false) {
      mergeCatalogHierarchy(graph, opts.ontFilter || 'ALL', opts);
    }
    const storeOnts = window.StudioStore?.get?.()?.ontologies || [];
    for (const ont of storeOnts) {
      if (opts.onlyOntologyId && ont.id !== opts.onlyOntologyId) continue;
      if (ont.ttlBody) {
        projectFromTurtle(ont.ttlBody, {
          ...opts,
          targetGraph: graph,
          ontologyName: ont.name || 'Custom .ttl'
        });
      }
    }
    return graph;
  }

  function getNeighborhood(graph, rawNodeId, depth = 1) {
    if (!graph) return { center: null, nodes: [], edges: [] };
    const startId = compactIri(rawNodeId, graph.prefixes);
    if (!graph.nodes.has(startId)) return { center: null, nodes: [], edges: [] };

    const visited = new Set([startId]);
    let frontier = [startId];
    const subEdges = [];

    for (let d = 0; d < depth; d++) {
      const nextFrontier = [];
      for (const nid of frontier) {
        for (const e of graph.adj.get(nid) || []) {
          subEdges.push({ source: nid, relation: e.relation, target: e.target, weight: e.weight });
          if (!visited.has(e.target)) {
            visited.add(e.target);
            nextFrontier.push(e.target);
          }
        }
      }
      frontier = nextFrontier;
    }

    return {
      center: graph.nodes.get(startId),
      nodes: [...visited].map((id) => graph.nodes.get(id)).filter(Boolean),
      edges: subEdges
    };
  }

  function getGraphStats(graph) {
    if (!graph) return { scopeKey: '', nodeCount: 0, edgeCount: 0, classCount: 0, instanceCount: 0, propertyCount: 0 };
    let classCount = 0;
    let instanceCount = 0;
    let propertyCount = 0;
    for (const n of graph.nodes.values()) {
      if (n.kind === 'class') classCount++;
      else if (n.kind === 'instance') instanceCount++;
      else if (n.kind === 'property') propertyCount++;
    }
    return {
      scopeKey: graph.scopeKey || '',
      nodeCount: graph.nodes.size,
      edgeCount: graph.edges.length,
      classCount,
      instanceCount,
      propertyCount
    };
  }

  return {
    DEFAULT_PREFIXES,
    compactIri,
    expandTerm,
    createEmptyGraph,
    ensureNode,
    addEdge,
    projectFromTurtle,
    projectFromTriples,
    mergeCatalogHierarchy,
    projectFromActiveWorkspace,
    getNeighborhood,
    getGraphStats
  };
})();