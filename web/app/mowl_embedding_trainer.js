// web/app/mowl_embedding_trainer.js
// Step 3 of the mOWL-style Ontological Corpus Parser pipeline.
// Trains per-scope SGNS distributional embeddings over ontology random walks,
// annotation walks, manual ontological sentence parses, and optional Word2Vec texts.

window.MowlEmbeddingTrainer = (() => {
  const DEFAULT_TRAIN_OPTS = {
    dim: 32,
    windowSize: 3,
    epochs: 6,
    learningRate: 0.04,
    negSamples: 4,
    manualWeight: 3,
    minCount: 1,
    maxPairsPerEpoch: 45000,
    seed: 1337
  };

  const modelRegistry = new Map();

  function createRng(seed = 1337) {
    let a = (Number(seed) >>> 0) || 1337;
    return function nextRand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function isOntologySymbol(sym) {
    const s = String(sym || '').trim();
    if (!s || s.startsWith('tok:') || s.startsWith('inv:')) return false;
    return /^[a-zA-Z0-9_-]*:[A-Za-z0-9_.-]+$/.test(s);
  }

  function isRelationSymbol(sym) {
    const s = String(sym || '').trim();
    if (s.startsWith('inv:')) return true;
    return /^(rdfs:|rdf:|owl:onProperty|skos:broader|skos:exactMatch|dul:[a-z]|cco:[a-z]|dlp:[a-z]|bfo:BFO_0000(05|06|08|1[0-9]|2[0-2]))/.test(s);
  }

  function normalizeLexToken(raw) {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/^[^\p{L}\p{N}_'-]+|[^\p{L}\p{N}_'-]+$/gu, '');
  }

  function buildManualSequences(manualAnnotations = [], repeatWeight = 3) {
    const seqs = [];
    const directMap = new Map();

    const recordDirect = (key, ontoClass) => {
      const k = normalizeLexToken(key);
      if (!k || !ontoClass) return;
      if (!directMap.has(k)) directMap.set(k, new Map());
      const counts = directMap.get(k);
      counts.set(ontoClass, (counts.get(ontoClass) || 0) + 1);
    };

    const weight = Math.max(1, Math.min(10, Number(repeatWeight) || 3));

    for (const item of manualAnnotations || []) {
      if (!item || typeof item !== 'object') continue;

      if (item.ontoClass && (item.form || item.lemma || item.gloss)) {
        const seq = [];
        if (item.form) {
          const f = normalizeLexToken(item.form);
          if (f) { seq.push(`tok:${f}`, f); recordDirect(f, item.ontoClass); }
        }
        if (item.lemma && normalizeLexToken(item.lemma) !== normalizeLexToken(item.form)) {
          const l = normalizeLexToken(item.lemma);
          if (l) { seq.push(`tok:${l}`, l); recordDirect(l, item.ontoClass); }
        }
        if (item.gloss) {
          for (const gTok of String(item.gloss).split(/[\s./-]+/).map(normalizeLexToken).filter(Boolean)) {
            seq.push(gTok);
            recordDirect(gTok, item.ontoClass);
          }
        }
        seq.push(item.relation || 'rdf:type', item.ontoClass);
        for (let r = 0; r < weight; r++) seqs.push(seq);
        continue;
      }

      const sentenceClassSeq = [];
      for (const tok of item.tokens || []) {
        const surf = normalizeLexToken(tok.surface || tok.form);
        const lem = normalizeLexToken(tok.lemma || surf);
        const cls = String(tok.ontoClass || '').trim();
        const role = String(tok.ontoRole || tok.rrgNode || '').trim();

        const tokSeq = [];
        if (surf) tokSeq.push(`tok:${surf}`, surf);
        if (lem && lem !== surf) tokSeq.push(`tok:${lem}`, lem);
        if (tok.gloss) {
          for (const g of String(tok.gloss).split(/[\s./-]+/).map(normalizeLexToken).filter(Boolean)) {
            tokSeq.push(g);
            if (cls) recordDirect(g, cls);
          }
        }
        if (cls) {
          if (surf) recordDirect(surf, cls);
          if (lem) recordDirect(lem, cls);
          tokSeq.push('rdf:type', cls);
          sentenceClassSeq.push(cls);
        }
        if (role) tokSeq.push(role);
        if (tokSeq.length >= 2) {
          for (let r = 0; r < weight; r++) seqs.push(tokSeq);
        }
      }

      if (sentenceClassSeq.length >= 2) {
        for (let r = 0; r < weight; r++) seqs.push(sentenceClassSeq);
      }

      for (const rel of item.relations || []) {
        if (!rel || !rel.source || !rel.relation || !rel.target) continue;
        const rSeq = [String(rel.source).trim(), String(rel.relation).trim(), String(rel.target).trim()];
        for (let r = 0; r < weight; r++) seqs.push(rSeq);
      }
    }

    return { sequences: seqs, directMap };
  }

  function sigmoid(x) {
    if (x > 6) return 0.9975;
    if (x < -6) return 0.0025;
    return 1 / (1 + Math.exp(-x));
  }

  function l2Normalize(vec) {
    let sumSq = 0;
    for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
    const norm = Math.sqrt(sumSq) || 1;
    const out = new Float32Array(vec.length);
    for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
    return out;
  }

  function cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB || vecA.length !== vecB.length || !vecA.length) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dot += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom > 1e-12 ? dot / denom : 0;
  }

  function trainModel(corpusId, walksOrResult = [], manualAnnotations = [], opts = {}) {
    const id = String(corpusId || 'default-mowl').trim();
    const cfg = { ...DEFAULT_TRAIN_OPTS, ...opts };
    const rng = createRng(cfg.seed);
    const t0 = performance.now ? performance.now() : Date.now();

    const walkSeqs = Array.isArray(walksOrResult)
      ? walksOrResult
      : (walksOrResult?.allSequences || walksOrResult?.walks || []);

    const extraTextSeqs = (Array.isArray(cfg.extraTextLines) ? cfg.extraTextLines : [])
      .map((line) =>
        String(line || '')
          .split(/\s+/)
          .map(normalizeLexToken)
          .filter(Boolean)
          .flatMap((tok) => [`tok:${tok}`, tok])
      )
      .filter((s) => s.length >= 2);

    const { sequences: manualSeqs, directMap } = buildManualSequences(manualAnnotations, cfg.manualWeight);
    const allSequences = [...walkSeqs, ...manualSeqs, ...extraTextSeqs].filter((s) => Array.isArray(s) && s.length >= 2);

    const freqMap = new Map();
    for (const seq of allSequences) {
      for (const rawTok of seq) {
        const sym = String(rawTok || '').trim();
        if (!sym) continue;
        freqMap.set(sym, (freqMap.get(sym) || 0) + 1);
      }
    }

    const vocab = [];
    const symToIdx = new Map();
    const classIndices = [];
    const relationIndices = [];

    for (const [sym, cnt] of freqMap.entries()) {
      if (cnt < cfg.minCount) continue;
      const idx = vocab.length;
      vocab.push({ sym, count: cnt });
      symToIdx.set(sym, idx);
      if (isOntologySymbol(sym)) {
        if (isRelationSymbol(sym)) relationIndices.push(idx);
        else classIndices.push(idx);
      }
    }

    const V = vocab.length;
    const D = Math.max(8, Math.min(128, Number(cfg.dim) || 32));

    if (V < 2) {
      const emptyModel = {
        corpusId: id,
        trainedAt: new Date().toISOString(),
        config: cfg,
        vocab: [],
        symToIdx: new Map(),
        classSymbols: [],
        relationSymbols: [],
        vectors: new Map(),
        directMap,
        stats: { corpusId: id, vocabSize: V, classCount: 0, sequenceCount: allSequences.length, pairsTrained: 0, durationMs: 0 }
      };
      modelRegistry.set(id, emptyModel);
      return emptyModel;
    }

    const powSum = vocab.reduce((acc, v) => acc + Math.pow(v.count, 0.75), 0) || 1;
    const cdf = new Float32Array(V);
    let running = 0;
    for (let i = 0; i < V; i++) {
      running += Math.pow(vocab[i].count, 0.75) / powSum;
      cdf[i] = running;
    }
    cdf[V - 1] = 1.0;

    const sampleNegative = (avoidIdx) => {
      const r = rng();
      let lo = 0;
      let hi = V - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (cdf[mid] < r) lo = mid + 1;
        else hi = mid;
      }
      return lo === avoidIdx ? (lo + 1) % V : lo;
    };

    const W_in = new Float32Array(V * D);
    const W_out = new Float32Array(V * D);
    const initScale = 0.5 / D;
    for (let i = 0; i < V * D; i++) {
      W_in[i] = (rng() - 0.5) * 2 * initScale;
      W_out[i] = 0;
    }

    const encodedSeqs = allSequences
      .map((seq) => seq.map((s) => symToIdx.get(String(s || '').trim())).filter((x) => x !== undefined))
      .filter((arr) => arr.length >= 2);

    const epochs = Math.max(1, Math.min(25, Number(cfg.epochs) || 6));
    const win = Math.max(1, Math.min(8, Number(cfg.windowSize) || 3));
    const negK = Math.max(1, Math.min(10, Number(cfg.negSamples) || 4));
    const maxPairs = Math.max(1000, Number(cfg.maxPairsPerEpoch) || 45000);
    const gradBuf = new Float32Array(D);
    let totalPairsTrained = 0;

    for (let ep = 0; ep < epochs; ep++) {
      const lr = Math.max(0.002, cfg.learningRate * (1 - ep / (epochs + 1)));
      let epochPairs = 0;

      for (let sIdx = 0; sIdx < encodedSeqs.length; sIdx++) {
        if (epochPairs >= maxPairs) break;
        const seq = encodedSeqs[sIdx];
        const len = seq.length;

        for (let pos = 0; pos < len; pos++) {
          if (epochPairs >= maxPairs) break;
          const center = seq[pos];
          const cOff = center * D;
          const start = Math.max(0, pos - win);
          const end = Math.min(len - 1, pos + win);

          for (let ctxPos = start; ctxPos <= end; ctxPos++) {
            if (ctxPos === pos) continue;
            const target = seq[ctxPos];
            gradBuf.fill(0);

            for (let k = 0; k <= negK; k++) {
              const label = k === 0 ? 1 : 0;
              const sampleIdx = k === 0 ? target : sampleNegative(target);
              const tOff = sampleIdx * D;

              let dot = 0;
              for (let d = 0; d < D; d++) dot += W_in[cOff + d] * W_out[tOff + d];
              const g = (label - sigmoid(dot)) * lr;

              for (let d = 0; d < D; d++) {
                gradBuf[d] += g * W_out[tOff + d];
                W_out[tOff + d] += g * W_in[cOff + d];
              }
            }

            for (let d = 0; d < D; d++) {
              W_in[cOff + d] += gradBuf[d];
            }

            epochPairs += 1;
            totalPairsTrained += 1;
          }
        }
      }
    }

    const vectors = new Map();
    for (let i = 0; i < V; i++) {
      const slice = W_in.subarray(i * D, (i + 1) * D);
      vectors.set(vocab[i].sym, l2Normalize(slice));
    }

    const durationMs = Math.round((performance.now ? performance.now() : Date.now()) - t0);
    const model = {
      corpusId: id,
      trainedAt: new Date().toISOString(),
      config: cfg,
      vocab,
      symToIdx,
      classSymbols: classIndices.map((i) => vocab[i].sym),
      relationSymbols: relationIndices.map((i) => vocab[i].sym),
      vectors,
      directMap,
      stats: {
        corpusId: id,
        vocabSize: V,
        classCount: classIndices.length,
        relationCount: relationIndices.length,
        walkSequences: walkSeqs.length,
        manualSequences: manualSeqs.length,
        sequenceCount: allSequences.length,
        pairsTrained: totalPairsTrained,
        durationMs
      }
    };

    modelRegistry.set(id, model);
    return model;
  }

  function getModel(corpusId) {
    return modelRegistry.get(String(corpusId || 'default-mowl').trim()) || null;
  }

  function getVector(corpusId, symbol) {
    const model = getModel(corpusId);
    if (!model || !symbol) return null;
    const raw = String(symbol).trim();
    if (model.vectors.has(raw)) return model.vectors.get(raw);
    const low = normalizeLexToken(raw);
    if (model.vectors.has(`tok:${low}`)) return model.vectors.get(`tok:${low}`);
    if (model.vectors.has(low)) return model.vectors.get(low);
    return null;
  }

  function getNearestNeighbors(corpusId, symbol, topK = 8, filterKind = null) {
    const model = getModel(corpusId);
    const targetVec = getVector(corpusId, symbol);
    if (!model || !targetVec) return [];

    const rawSym = String(symbol).trim();
    const candidates =
      filterKind === 'class'
        ? model.classSymbols
        : filterKind === 'relation'
        ? model.relationSymbols
        : [...model.vectors.keys()];

    const scored = [];
    for (const sym of candidates) {
      if (sym === rawSym || sym === `tok:${normalizeLexToken(rawSym)}`) continue;
      if (filterKind === 'token' && isOntologySymbol(sym)) continue;
      const vec = model.vectors.get(sym);
      if (!vec) continue;
      scored.push({ symbol: sym, score: Number(cosineSimilarity(targetVec, vec).toFixed(4)) });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, Math.max(1, Number(topK) || 8));
  }

  // Alias used by AiAgentBridge.getEmbeddingContext
  function nearestNeighbors(corpusId, symbol, topK = 3) {
    return getNearestNeighbors(corpusId, symbol, topK, null);
  }

  function predictClassesForTokens(corpusId, tokens = [], topK = 5) {
    const model = getModel(corpusId);
    if (!model || !model.classSymbols.length) return [];

    const tokList = Array.isArray(tokens) ? tokens : [tokens];
    const queryTerms = [];

    for (const t of tokList) {
      if (typeof t === 'string') {
        const clean = normalizeLexToken(t);
        if (clean) queryTerms.push(clean);
      } else if (t && typeof t === 'object') {
        if (t.surface) queryTerms.push(normalizeLexToken(t.surface));
        if (t.lemma) queryTerms.push(normalizeLexToken(t.lemma));
        if (t.gloss) {
          for (const g of String(t.gloss).split(/[\s./-]+/).map(normalizeLexToken).filter(Boolean)) {
            queryTerms.push(g);
          }
        }
      }
    }

    const uniqueTerms = [...new Set(queryTerms.filter(Boolean))];
    if (!uniqueTerms.length) return [];

    const directBoosts = new Map();
    for (const term of uniqueTerms) {
      const hits = model.directMap?.get(term);
      if (hits) {
        for (const [cls, cnt] of hits.entries()) {
          directBoosts.set(cls, (directBoosts.get(cls) || 0) + cnt);
        }
      }
    }

    const D = model.config.dim || 32;
    const centroid = new Float32Array(D);
    let matchedVecCount = 0;
    for (const term of uniqueTerms) {
      const vec = getVector(corpusId, `tok:${term}`) || getVector(corpusId, term);
      if (vec) {
        for (let d = 0; d < D; d++) centroid[d] += vec[d];
        matchedVecCount += 1;
      }
    }
    const normCentroid = matchedVecCount > 0 ? l2Normalize(centroid) : null;

    const results = [];
    for (const cls of model.classSymbols) {
      const directCnt = directBoosts.get(cls) || 0;
      const clsVec = model.vectors.get(cls);
      const embedSim = normCentroid && clsVec ? cosineSimilarity(normCentroid, clsVec) : 0;
      const combinedScore = embedSim + (directCnt > 0 ? 0.55 + Math.min(0.4, directCnt * 0.1) : 0);

      if (combinedScore > 0.05 || directCnt > 0) {
        results.push({
          ontoClass: cls,
          score: Number(combinedScore.toFixed(4)),
          embeddingSimilarity: Number(embedSim.toFixed(4)),
          manualSupport: directCnt,
          source: directCnt > 0 && matchedVecCount > 0
            ? 'manual+mowl-walk'
            : directCnt > 0
            ? 'manual-binding'
            : 'mowl-walk-embedding'
        });
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, Math.max(1, Number(topK) || 5));
  }

  function exportPythonMowlScript(corpusId, opts = {}) {
    const model = getModel(corpusId);
    const cfg = model?.config || DEFAULT_TRAIN_OPTS;
    const ttlFile = opts.ttlFileName || 'ontology.ttl';
    const walksFile = opts.walksFileName || 'mowl_walks.txt';

    return `# Runnable mOWL Random-Walk + Word2Vec Ontological Embedding Script
# Exported from Typology Index Studio (Scope: ${corpusId || 'default-mowl'})
# Install: pip install mowl-borg gensim

import mowl
mowl.init_jvm("2g")

from mowl.datasets import PathDataset
from mowl.projection import DL2VecProjector
from mowl.walking import DeepWalk
from gensim.models import Word2Vec

dataset = PathDataset("${ttlFile}")
projector = DL2VecProjector(bidirectional_taxonomy=True)
edges = projector.project(dataset.ontology)

walker = DeepWalk(
    num_walks=${cfg.numWalks || 15},
    walk_length=${cfg.walkLength || 10},
    alpha=0.1,
    workers=4,
    outfile="${walksFile}"
)
walker.walk(edges)

with open("${walksFile}", "r", encoding="utf-8") as f:
    sentences = [line.strip().split() for line in f if line.strip()]

w2v = Word2Vec(
    sentences=sentences,
    vector_size=${cfg.dim || 32},
    window=${cfg.windowSize || 3},
    min_count=${cfg.minCount || 1},
    sg=1,
    negative=${cfg.negSamples || 4},
    epochs=${cfg.epochs || 6},
    seed=${cfg.seed || 1337}
)

print("Trained mOWL vocabulary size:", len(w2v.wv))
for sym in list(w2v.wv.index_to_key)[:5]:
    print(sym, "->", w2v.wv.most_similar(sym, topn=3))
`;
  }

  return {
    DEFAULT_TRAIN_OPTS,
    trainModel,
    getModel,
    getVector,
    cosineSimilarity,
    getNearestNeighbors,
    nearestNeighbors,
    predictClassesForTokens,
    exportPythonMowlScript
  };
})();