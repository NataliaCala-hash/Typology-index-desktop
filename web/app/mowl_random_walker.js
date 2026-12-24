// web/app/mowl_random_walker.js
// Step 2 of the mOWL-style Ontological Corpus Parser pipeline.
// Runs configurable, relation-weighted random walks (DeepWalk / Node2Vec / OWL2Vec* style)
// over a projected ontology graph from MowlGraphProjector with scopeKey metadata.

window.MowlRandomWalker = (() => {
  const DEFAULT_CONFIG = {
    numWalks: 15,
    walkLength: 10,
    includeRelations: true,
    allowInverse: true,
    p: 1.0,
    q: 1.0,
    alphaRestart: 0.0,
    relationWeights: {},
    nodesOfInterest: null,
    includeAnnotations: true,
    seed: 42
  };

  function createRng(seed = 42) {
    let a = (Number(seed) >>> 0) || 42;
    return function nextRand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function tokenizeAnnotationText(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\p{L}_'-]+/gu, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
  }

  function getNeighborSet(graph, nodeId) {
    const out = new Set();
    for (const e of graph.adj.get(nodeId) || []) {
      out.add(e.target);
    }
    return out;
  }

  function pickWeightedEdge(edges, weights, rng) {
    let total = 0;
    for (let i = 0; i < weights.length; i++) total += weights[i];
    if (total <= 0) return edges[Math.floor(rng() * edges.length)];

    let r = rng() * total;
    for (let i = 0; i < edges.length; i++) {
      r -= weights[i];
      if (r <= 0) return edges[i];
    }
    return edges[edges.length - 1];
  }

  function sampleBiasedWalk(graph, startNode, length = 10, opts = {}) {
    if (!graph || !graph.nodes?.has(startNode)) return [];

    const cfg = { ...DEFAULT_CONFIG, ...opts };
    const rng = typeof opts._rng === 'function' ? opts._rng : createRng(cfg.seed);
    const maxHops = Math.max(1, Number(length) || cfg.walkLength);
    const p = Math.max(0.05, Number(cfg.p) || 1.0);
    const q = Math.max(0.05, Number(cfg.q) || 1.0);
    const alphaRestart = Math.max(0, Math.min(0.95, Number(cfg.alphaRestart) || 0));
    const relOverrides = cfg.relationWeights || {};

    const walk = [startNode];
    let current = startNode;
    let prev = null;
    let prevNeighbors = null;

    for (let step = 0; step < maxHops; step++) {
      if (alphaRestart > 0 && current !== startNode && rng() < alphaRestart) {
        current = startNode;
        prev = null;
        prevNeighbors = null;
        walk.push(current);
        continue;
      }

      const rawEdges = graph.adj.get(current) || [];
      const candidates = cfg.allowInverse
        ? rawEdges
        : rawEdges.filter((e) => !String(e.relation || '').startsWith('inv:'));

      if (!candidates.length) break;

      if (prev && !prevNeighbors) {
        prevNeighbors = getNeighborSet(graph, prev);
      }

      const weights = candidates.map((edge) => {
        const baseW = Number.isFinite(relOverrides[edge.relation])
          ? relOverrides[edge.relation]
          : (Number(edge.weight) || 1.0);

        let bias = 1.0;
        if (prev) {
          if (edge.target === prev) bias = 1.0 / p;
          else if (prevNeighbors && prevNeighbors.has(edge.target)) bias = 1.0;
          else bias = 1.0 / q;
        }
        return Math.max(0.001, baseW * bias);
      });

      const chosen = pickWeightedEdge(candidates, weights, rng);
      if (cfg.includeRelations && chosen.relation) {
        walk.push(chosen.relation);
      }
      walk.push(chosen.target);

      prev = current;
      prevNeighbors = null;
      current = chosen.target;
    }

    return walk;
  }

  function generateAnnotationSequences(graph, nodesFilter = null) {
    if (!graph || !graph.nodes) return [];
    const sequences = [];

    for (const [nodeId, node] of graph.nodes.entries()) {
      if (nodesFilter && !nodesFilter.has(nodeId)) continue;

      const labelTokens = tokenizeAnnotationText(node.label);
      if (labelTokens.length) {
        sequences.push([nodeId, 'rdfs:label', ...labelTokens]);
      }

      for (const ann of node.annotations || []) {
        const annTokens = tokenizeAnnotationText(ann);
        if (annTokens.length) {
          sequences.push([nodeId, 'rdfs:comment', ...annTokens.slice(0, 24)]);
        }
      }
    }

    return sequences;
  }

  function generateWalks(graph, config = {}) {
    const scopeKey = config.scopeKey || graph?.scopeKey || 'default';
    if (!graph || !graph.nodes || graph.nodes.size === 0) {
      return {
        scopeKey,
        walks: [],
        annotationWalks: [],
        allSequences: [],
        stats: { scopeKey, startNodes: 0, walkCount: 0, annotationCount: 0, totalSequences: 0, totalTokens: 0, uniqueSymbols: 0 },
        config: { ...DEFAULT_CONFIG, ...config }
      };
    }

    const cfg = { ...DEFAULT_CONFIG, ...config };
    const rng = createRng(cfg.seed);
    const numWalks = Math.max(1, Number(cfg.numWalks) || 15);
    const walkLength = Math.max(1, Number(cfg.walkLength) || 10);

    let filterSet = null;
    if (cfg.nodesOfInterest) {
      const list = Array.isArray(cfg.nodesOfInterest)
        ? cfg.nodesOfInterest
        : [...cfg.nodesOfInterest];
      const compacted = list
        .map((id) => window.MowlGraphProjector?.compactIri?.(id, graph.prefixes) || String(id).trim())
        .filter((id) => graph.nodes.has(id));
      if (compacted.length) filterSet = new Set(compacted);
    }

    const startNodes = filterSet ? [...filterSet] : [...graph.nodes.keys()];
    const walks = [];

    for (let r = 0; r < numWalks; r++) {
      const roundNodes = [...startNodes];
      for (let i = roundNodes.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = roundNodes[i];
        roundNodes[i] = roundNodes[j];
        roundNodes[j] = tmp;
      }

      for (const nodeId of roundNodes) {
        const w = sampleBiasedWalk(graph, nodeId, walkLength, { ...cfg, _rng: rng });
        if (w.length >= 2) walks.push(w);
      }
    }

    const annotationWalks = cfg.includeAnnotations
      ? generateAnnotationSequences(graph, filterSet)
      : [];

    const allSequences = [...walks, ...annotationWalks];
    const stats = getWalkStats(allSequences, startNodes.length, walks.length, annotationWalks.length, scopeKey);

    return {
      scopeKey,
      walks,
      annotationWalks,
      allSequences,
      stats,
      config: cfg
    };
  }

  function getWalkStats(sequences = [], startNodes = 0, walkCount = null, annotationCount = 0, scopeKey = '') {
    const vocab = new Set();
    let totalTokens = 0;
    for (const seq of sequences) {
      totalTokens += seq.length;
      for (const tok of seq) vocab.add(tok);
    }
    return {
      scopeKey,
      startNodes,
      walkCount: walkCount !== null ? walkCount : sequences.length,
      annotationCount,
      totalSequences: sequences.length,
      totalTokens,
      uniqueSymbols: vocab.size
    };
  }

  function exportWalkCorpusText(walksOrResult) {
    const seqs = Array.isArray(walksOrResult)
      ? walksOrResult
      : (walksOrResult?.allSequences || walksOrResult?.walks || []);
    return seqs.map((seq) => (Array.isArray(seq) ? seq.join(' ') : String(seq))).join('\n');
  }

  return {
    DEFAULT_CONFIG,
    sampleBiasedWalk,
    generateAnnotationSequences,
    generateWalks,
    getWalkStats,
    exportWalkCorpusText
  };
})();